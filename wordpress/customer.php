<?php
defined('ABSPATH') || exit;
const KV_SHOP = 'https://kayvoguestore.vercel.app';

require_once __DIR__ . '/payments.php';

function kv_fail($message, $status = 400) {
    wp_send_json_error(['message'=>$message], $status);
}

function kv_customer($user) {
    return $user instanceof WP_User && !array_diff($user->roles, ['customer']) && in_array('customer', $user->roles, true);
}

function kv_identity($user) {
    return ['id'=>$user->ID, 'email'=>$user->user_email, 'name'=>$user->display_name,
        'firstName'=>$user->first_name, 'lastName'=>$user->last_name, 'createdAt'=>$user->user_registered];
}

function kv_auth($action, $data) {
    $email = sanitize_email($data['email'] ?? '');
    $password = (string)($data['password'] ?? '');
    $key = 'kv_attempt_' . md5($_SERVER['REMOTE_ADDR'] . ':' . $action);
    $tries = (int)get_transient($key);
    if ($tries >= 12) kv_fail('Please try again in 15 minutes.', 429);
    set_transient($key, $tries + 1, 900);
    if ($action === 'forgot') {
        $u = get_user_by('email', $email);
        if (kv_customer($u)) {
            $reset = get_password_reset_key($u);
            if (!is_wp_error($reset)) {
                $url = KV_SHOP . '/forgot-password#' . http_build_query(['login'=>$u->user_login,'key'=>$reset]);
                wp_mail($email, 'Reset your KayVogue password', "Use this link to choose a new password. Ignore this email if you did not request it.\n" . $url);
            }
        }
        return ['sent'=>true];
    }
    if (strlen($password) > 256) kv_fail('Password too long.');
    if ($action === 'reset') {
        $u = check_password_reset_key($data['key'] ?? '', $data['login'] ?? '');
        if (!kv_customer($u) || strlen($password) < 8) kv_fail('Check your reset link and use at least 8 characters.');
        reset_password($u, $password);
        kv_verify_mailbox($u);
        WP_Session_Tokens::get_instance($u->ID)->destroy_all();
        $session = WP_Session_Tokens::get_instance($u->ID)->create(time() + 7 * DAY_IN_SECONDS);
        return ['user'=>kv_identity($u), 'token'=>$u->ID . '.' . $session];
    }
    if (!is_email($email) || !$password) kv_fail('Enter your email and password.');
    if ($action === 'register') {
        $name = sanitize_text_field($data['name'] ?? '');
        if (!$name || strlen($password) < 8) kv_fail('Enter a name and at least 8 password characters.');
        $parts = explode(' ', $name, 2);
        $id = wc_create_new_customer($email, '', $password, [
            'first_name'=>$parts[0], 'last_name'=>$parts[1] ?? '', 'display_name'=>$name, 'role'=>'customer'
        ]);
        if (is_wp_error($id)) kv_fail('Could not register this email. Try signing in or resetting your password.');
        $user = get_userdata($id);
    } else {
        $user = wp_authenticate($email, $password);
    }
    if (!kv_customer($user)) kv_fail('Check your customer email and password.', 401);
    if ($action === 'login') delete_transient($key);
    $token = WP_Session_Tokens::get_instance($user->ID)->create(time() + 7 * DAY_IN_SECONDS);
    return ['user'=>kv_identity($user), 'token'=>$user->ID . '.' . $token];
}

function kv_order_summary($order) {
    $items = [];
    foreach ($order->get_items() as $item) {
        $items[] = ['id'=>$item->get_id(), 'name'=>$item->get_name(), 'product_id'=>$item->get_product_id(),
            'variation_id'=>$item->get_variation_id(), 'quantity'=>$item->get_quantity(),
            'color'=>$item->get_meta('color') ?: $item->get_meta('pa_color'),
            'size'=>$item->get_meta('size') ?: $item->get_meta('pa_size'),
            'total'=>$item->get_total(), 'price'=>$order->get_item_total($item)];
    }
    return ['id'=>$order->get_id(), 'status'=>$order->get_status(), 'date_created'=>$order->get_date_created()->date('c'),
        'total'=>$order->get_total(), 'shipping_total'=>$order->get_shipping_total(),
        'billing'=>$order->get_address(), 'shipping'=>$order->get_address('shipping'),
        'payment_method_title'=>$order->get_payment_method_title(), 'line_items'=>$items];
}

function kv_checkout($user, $data, $submit) {
    $lines = $data['line_items'] ?? [];
    if (!is_array($lines) || !$lines || count($lines)>240) kv_fail('Check your bag.');
    $address = [];
    foreach (['first_name','last_name','address_1','address_2','city','state','postcode','phone'] as $field) {
        $address[$field] = sanitize_text_field($data['billing'][$field] ?? '');
        if (!$address[$field] && !in_array($field, ['postcode','address_2'], true)) kv_fail('Complete your delivery details.');
    }
    $address['email'] = $user ? $user->user_email : trim($data['billing']['email'] ?? '');
    if (!is_email($address['email'])) kv_fail('Enter a valid email.');
    $uid = $user ? $user->ID : 0;
    $online = ($data['payment_method'] ?? '') === 'kv_paystack';
    if ($online && !kv_paystack_key()) kv_fail('Paystack is unavailable. Select bank transfer.');
    if (get_woocommerce_currency() !== 'NGN') kv_fail('Check store currency.');
    $address['country'] = 'NG';
    $states = WC()->countries->get_states('NG');
    $state = array_search($address['state'], $states, true);
    if ($address['state'] === 'FCT') $state = 'FC';
    if (!$state) kv_fail('Choose a Nigerian state.');
    $address['state'] = $state;
    $fee = ['LA'=>1200, 'FC'=>1500][$state] ?? 1800;
    $total = $fee;
    $items = [];
    $review = [];
    $ref = sanitize_text_field($data['reference'] ?? '');
    if ($submit) {
        if (!wp_is_uuid($ref, 4)) kv_fail('Missing checkout reference.');
        $lock = 'kv_checkout_' . md5($uid . ':' . $address['email'] . ':' . $ref);
        $prior = get_transient($lock);
        if ($prior && ($saved = wc_get_order($prior)) && $saved->get_customer_id() === $uid) {
            if ($saved->get_payment_method() === 'kv_paystack' && $saved->has_status('pending'))
                return ['url'=>$saved->get_meta('_kv_pay_url'), 'reference'=>$saved->get_meta('_kv_paystack')];
            kv_fail('Order already received. Check your email before retrying.');
        }
    }
    foreach ($lines as $line) {
        $id = absint($line['variation_id'] ?? $line['product_id'] ?? 0);
        $qty = $line['quantity'] ?? 0;
        $product = wc_get_product($id);
        if (!$product || !$product->is_purchasable() || !$product->is_in_stock() ||
            !$product->is_type(['simple','variation']) || $product->get_status() !== 'publish' ||
            !is_int($qty) || $qty < 1 || isset($items[$id]) || !$product->has_enough_stock($qty) ||
            ($product->is_sold_individually() && $qty > 1) ||
            ($product->get_parent_id() ?: $id) !== ($line['product_id'] ?? 0)) kv_fail('An item is unavailable. Check your bag.');
        if ($product->managing_stock() && $product->get_stock_quantity() - wc_get_held_stock_quantity($product) < $qty)
            kv_fail('A piece is currently reserved. Check your bag.');
        $item = new WC_Order_Item_Product();
        $item->set_product($product);
        $item->set_quantity($qty);
        $value = (float)$product->get_price() * $qty;
        $item->set_subtotal($value);
        $item->set_total($value);
        $total += $value;
        $items[$id] = $item;
        $review[] = ['product_id'=>$item->get_product_id(), 'variation_id'=>$item->get_variation_id(),
            'color'=>$item->get_meta('color') ?: $item->get_meta('pa_color'),
            'size'=>$item->get_meta('size') ?: $item->get_meta('pa_size'), 'quantity'=>$qty, 'total'=>$value];
    }
    if (abs($total - (float)($data['expectedTotal'] ?? -1)) > 0.01) kv_fail('Pricing has changed. Refresh your bag before paying.');
    // A quote uses real WooCommerce line items in memory, without creating an order.
    if (!$submit) return ['total'=>$total,'items'=>$review, 'fee'=>$fee, 'paystack'=>!!kv_paystack_key()];
    if (!$online) {
        $bytes = base64_decode($data['receiptBase64'] ?? '', true);
        if (!$bytes || strlen($bytes) > 2097152) kv_fail('Upload a receipt under 2 MB.');
        $mime = (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        if (!in_array($mime, ['image/jpeg','image/png','application/pdf'], true)) kv_fail('Choose a JPEG, PNG or PDF receipt.');
    }
    if (!add_option($lock, time(), '', false)) kv_fail('This checkout is already processing. Check your orders before retrying.');
    try {
        $order = new WC_Order();
        $order->set_customer_id($uid);
        $order->set_created_via('kayvogue');
        $order->set_address($address, 'billing');
        $order->set_address($address, 'shipping');
        $order->set_payment_method($online ? 'kv_paystack' : 'opay_transfer');
        $order->set_payment_method_title($online ? 'Paystack' : 'OPay Transfer');
        $order->update_meta_data('_kv_reference', $ref);
        if (!$online) $order->update_meta_data('_kv_receipt', [$mime, base64_encode($bytes)]);
        foreach ($items as $item) $order->add_item($item);
        $shipping = new WC_Order_Item_Shipping();
        $shipping->set_method_title('Delivery');
        $shipping->set_method_id('flat_rate');
        $shipping->set_total($fee);
        $order->add_item($shipping);
        $order->set_total($total);
        $order->save();
        wc_reserve_stock_for_order($order);
        if ($online) {
            $start = kv_start_payment($order);
            set_transient($lock, $order->get_id(), 7 * DAY_IN_SECONDS);
            return $start;
        }
        $order->update_status('on-hold', 'OPay receipt submitted for manual verification.');
        if (!$order->has_status('on-hold')) throw new Exception('Order status unavailable');
        set_transient($lock, $order->get_id(), 7 * DAY_IN_SECONDS);
        kv_queue_sync();
        return kv_order_summary($order);
    } catch (Throwable $e) {
        if (isset($order) && $order->get_id() && $order->has_status('pending')) $order->update_status('failed');
        kv_fail('Could not confirm the order. Check your dashboard before retrying.', 409);
    } finally {
        delete_option($lock);
    }
}


function kv_handle_store($d) {
    $action = $d['action'] ?? '';
    if (in_array($action, ['register','login','forgot','reset'], true)) return kv_auth($action, $d);
    if (in_array($action, ['review','submit','verify'], true)) {
        $rate = 'kv_' . $action . '_' . md5($_SERVER['REMOTE_ADDR']);
        $count = (int)get_transient($rate);
        if ($count >= ($action === 'submit' ? 8 : 80)) kv_fail('Please retry later.', 429);
        set_transient($rate, $count + 1, 600);
        if ($action === 'verify') {
            if (!preg_match('/^kv-([0-9]+)-[A-Za-z0-9]{32}$/D', $d['reference'] ?? '', $match))
                kv_fail('Missing payment reference.');
            return ['paid'=>kv_verify_payment((int)$match[1], $match[0])];
        }
        if (empty($d['token'])) return kv_checkout(null, $d, $action === 'submit');
    }
    $parts = explode('.', $d['token'] ?? '', 2);
    $uid = absint($parts[0]);
    $user = $uid ? get_userdata($uid) : null;
    if (!kv_customer($user) || empty($parts[1]) || !WP_Session_Tokens::get_instance($uid)->verify($parts[1]))
        kv_fail('Sign in again to continue.', 401);
    if ($action === 'logout') {
        WP_Session_Tokens::get_instance($uid)->destroy($parts[1]);
        return true;
    }
    if ($action === 'session') return kv_identity($user);
    if ($action === 'orders') {
        $orders = wc_get_orders(['type'=>'shop_order', 'customer_id'=>$uid, 'limit'=>-1, 'orderby'=>'date', 'order'=>'DESC']);
        return array_map('kv_order_summary', $orders);
    }
    if ($action === 'review' || $action === 'submit') return kv_checkout($user, $d, $action === 'submit');
    kv_fail('Unknown action.');
}

// InfinityFree requires a browser session. Keep all WordPress requests on its own origin.
add_action('template_redirect', function() {
    if (!isset($_GET['kv_customer'])) return;
    nocache_headers();
    header('Referrer-Policy: same-origin');
    header('Content-Security-Policy: default-src \'none\'; connect-src \'self\'; script-src \'unsafe-inline\'; frame-ancestors ' . KV_SHOP);
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (($_SERVER['HTTP_ORIGIN'] ?? '') !== untrailingslashit(home_url()) ||
            ($_SERVER['HTTP_X_KV_REQUEST'] ?? '') !== '1') kv_fail('Invalid origin.', 403);
        wp_set_current_user(0);
        try {
            $body = json_decode(file_get_contents('php://input'), true);
            if (!is_array($body)) kv_fail('Invalid request.');
            wp_send_json_success(kv_handle_store($body));
        } catch (Throwable $e) {
            wp_send_json_error(['message'=>'Unable to process this request. Please retry.'], 500);
        }
    }
    header('Content-Type: text/html; charset=UTF-8');
    ?>
    <!doctype html><title>KayVogue customer service</title>
    <body><h2>KayVogue</h2><p id="status">Connecting to your account…</p><script>
    const shopWindow = window.parent === window ? window.opener : window.parent;
    const shopOrigin = <?php echo wp_json_encode(KV_SHOP); ?>;
    window.addEventListener('message', async event => {
      if (event.origin !== shopOrigin || event.source !== shopWindow || !event.data?.requestId) return;
      const {requestId, payload} = event.data;
      try {
        const res = await fetch('/?kv_customer=1', {
          method:'POST', headers:{'Content-Type':'application/json','X-KV-Request':'1'},
          body: JSON.stringify(payload)
        });
        const result = await res.json();
        shopWindow.postMessage({requestId, result, status:res.status}, shopOrigin);
      } catch {
        shopWindow.postMessage({requestId, result:{success:false,data:{message:'Store connection interrupted. Please retry.'}}}, shopOrigin);
      }
    });
    if (shopWindow) {
      shopWindow.postMessage({ready:'kv_customer'},shopOrigin);
      document.getElementById('status').textContent = 'Return to KayVogue to continue. Keep this window open while shopping.';
      if (window.parent === window) {
        shopWindow.focus();
        setInterval(() => { if (shopWindow.closed) window.close(); }, 3000);
      }
    }
    </script>
    <?php
    exit;
}, -100);

add_action('woocommerce_admin_order_data_after_billing_address', function($order) {
    if (!current_user_can('manage_woocommerce') || !$order->get_meta('_kv_receipt')) return;
    $url = admin_url('admin-post.php?action=kv_receipt&id=' . $order->get_id());
    echo '<p><a href="' . esc_url(wp_nonce_url($url, 'kv_receipt_' . $order->get_id())) . '">Download OPay receipt</a></p>';
});
add_action('admin_post_kv_receipt', function() {
    $id = absint($_GET['id'] ?? 0);
    if (!current_user_can('manage_woocommerce')) wp_die('Unauthorized.');
    check_admin_referer('kv_receipt_' . $id);
    $order = wc_get_order($id);
    if (!$order || !($receipt = $order->get_meta('_kv_receipt'))) wp_die('No receipt.');
    $ext = ['image/png'=>'png','image/jpeg'=>'jpg','application/pdf'=>'pdf'][$receipt[0]] ?? 'bin';
    nocache_headers();
    header('X-Content-Type-Options: nosniff');
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="receipt-' . $id . '.' . $ext . '"');
    echo base64_decode($receipt[1]);
    exit;
});
