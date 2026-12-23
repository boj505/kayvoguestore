<?php
defined('ABSPATH') || exit;

function kv_paystack_key() {
    $s = get_option('woocommerce_paystack_settings', []);
    if (($s['enabled'] ?? '') !== 'yes' || ($s['testmode'] ?? 'yes') !== 'no') return '';
    $key = trim($s['live_secret_key'] ?? '');
    return strpos($key, 'sk_live_') === 0 ? $key : '';
}

function kv_paystack_request($path, $payload = null) {
    $key = kv_paystack_key();
    if (!$key) return null;
    $args = ['timeout'=>18, 'redirection'=>0, 'headers'=>[
        'Authorization'=>'Bearer ' . $key, 'Content-Type'=>'application/json'
    ]];
    if ($payload !== null) {
        $args['method'] = 'POST';
        $args['body'] = wp_json_encode($payload);
    }
    $res = wp_remote_request('https://api.paystack.co/transaction/' . $path, $args);
    if (is_wp_error($res) || wp_remote_retrieve_response_code($res) !== 200) return null;
    $body = json_decode(wp_remote_retrieve_body($res), true);
    return ($body['status'] ?? false) === true ? $body['data'] : null;
}

function kv_start_payment($order) {
    $id = $order->get_id();
    $ref = 'kv-' . $id . '-' . wp_generate_password(32, false);
    $data = kv_paystack_request('initialize', [
        'amount'=>(int)round($order->get_total()*100), 'currency'=>'NGN',
        'email'=>$order->get_billing_email(), 'reference'=>$ref,
        'channels'=>['card','bank','bank_transfer','ussd'],
        'callback_url'=>KV_SHOP . '/payment-return'
    ]);
    $url = $data['authorization_url'] ?? '';
    if (($data['reference'] ?? '') !== $ref || !preg_match('~^https://checkout\.paystack\.com/[A-Za-z0-9_-]+$~D', $url))
        throw new Exception('Unable to initialize Paystack');
    $order->update_meta_data('_kv_paystack', $ref);
    $order->update_meta_data('_kv_pay_url', $url);
    $order->save();
    wp_schedule_single_event(time()+120, 'kv_payment_poll', [$id, 0]);
    return ['url'=>$url, 'reference'=>$ref];
}

function kv_payment_matches($data, $order) {
    return ($data['status'] ?? '') === 'success' && ($data['domain'] ?? '') === 'live'
        && ($data['reference'] ?? '') === $order->get_meta('_kv_paystack')
        && ($data['currency'] ?? '') === 'NGN' && $order->get_currency() === 'NGN'
        && ($data['amount'] ?? null) === (int)round($order->get_total()*100)
        && strtolower($data['customer']['email'] ?? '') === strtolower($order->get_billing_email())
        && !empty($data['id']);
}

function kv_verify_payment($id, $ref) {
    $order = wc_get_order($id);
    if (!$order || $order->get_payment_method() !== 'kv_paystack' || !$ref ||
        !hash_equals((string)$order->get_meta('_kv_paystack'), $ref)) return false;
    if ($order->is_paid()) return true;
    $lock = 'kv_verify_' . $id;
    if (!add_option($lock, time(), '', false)) return false;
    try {
        $data = kv_paystack_request('verify/' . rawurlencode($ref));
        if (!kv_payment_matches($data, $order)) return false;
        if (!$order->has_status('pending')) {
            if (!$order->get_meta('_kv_late_payment')) {
                $order->add_order_note('Paystack received a late payment. Check stock and reconcile before dispatch.');
                $order->update_meta_data('_kv_late_payment', true);
                $order->save();
            }
            return false;
        }
        $order->payment_complete((string)$data['id']);
        return $order->is_paid();
    } finally {
        delete_option($lock);
    }
}

add_action('kv_payment_poll', function($id, $attempt) {
    $order = wc_get_order($id);
    if (!$order || $order->is_paid()) return;
    if (!kv_verify_payment($id, $order->get_meta('_kv_paystack')) && $attempt < 9)
        wp_schedule_single_event(time()+min(3600, 180*($attempt+1)), 'kv_payment_poll', [$id, $attempt+1]);
}, 10, 2);

// Only a paid order can provision a guest. Never issue a session from a billing email.
function kv_paid_customer($id) {
    $order = wc_get_order($id);
    if (!$order || $order->get_created_via() !== 'kayvogue' || !$order->is_paid() || $order->get_customer_id()) return;
    $email = $order->get_billing_email();
    $user = get_user_by('email', $email);
    if (!$user) {
        $uid = wc_create_new_customer($email, '', wp_generate_password(40), [
            'first_name'=>$order->get_billing_first_name(), 'last_name'=>$order->get_billing_last_name()
        ]);
        if (is_wp_error($uid)) {
            $order->add_order_note('Customer creation failed. Check the billing address.');
            return;
        }
        $user = get_userdata($uid);
    }
    if (!kv_customer($user)) {
        $order->add_order_note('Please review the guest account association manually.');
        return;
    }
    // Existing accounts must prove mailbox ownership before receiving guest order details.
    if (isset($uid) || get_user_meta($user->ID, '_kv_verified_email', true) === $email) {
        $order->set_customer_id($user->ID);
        $order->save();
    } else {
        $order->update_meta_data('_kv_claim_customer', $user->ID);
        $order->save();
    }
    $url = KV_SHOP . '/profile';
    $message = "Payment confirmed. Sign in to track your order at " . $url;
    if (!get_user_meta($user->ID, '_kv_verified_email', true) || !$order->get_customer_id()) {
        $reset = get_password_reset_key($user);
        if (is_wp_error($reset)) return;
        $url = KV_SHOP . '/forgot-password#' . http_build_query(['login'=>$user->user_login,'key'=>$reset,'setup'=>1]);
        $message = "Payment confirmed. Set your KayVogue password to access your order and dashboard.\n" . $url;
    }
    if (!wp_mail($email, 'Track your KayVogue order', $message))
        $order->add_order_note('Account email failed. Check WordPress mail delivery.');
}
add_action('woocommerce_order_status_processing', 'kv_paid_customer');
add_action('woocommerce_order_status_completed', 'kv_paid_customer');

function kv_verify_mailbox($user) {
    update_user_meta($user->ID, '_kv_verified_email', $user->user_email);
    $orders = wc_get_orders(['type'=>'shop_order', 'customer_id'=>0, 'billing_email'=>$user->user_email,
        'status'=>['processing','completed'], 'limit'=>-1]);
    foreach ($orders as $order) {
        if ((int)$order->get_meta('_kv_claim_customer') !== $user->ID) continue;
        $order->set_customer_id($user->ID);
        $order->delete_meta_data('_kv_claim_customer');
        $order->save();
    }
}
