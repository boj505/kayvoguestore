<?php
// Offline WooCommerce doubles. No network, real users, orders or emails.
if (PHP_SAPI !== 'cli') exit;
define('ABSPATH', __DIR__);
define('KV_SHOP','https://example.com');
function add_action(...$args) {}
function wc_get_order($id) { return $GLOBALS['order']; }
function get_user_by(...$args) { return $GLOBALS['existing']; }
function wc_create_new_customer(...$args) { $GLOBALS['created']++; return 42; }
function get_userdata($id) { return (object)['ID'=>$id, 'user_login'=>'test']; }
function kv_customer($u) { return $u->ID === 42; }
function get_password_reset_key($u) { return 'dummy'; }
function is_wp_error($value) { return false; }
function get_user_meta(...$args) { return ''; }
function wp_mail(...$args) { $GLOBALS['mail']++; return true; }
function get_option(...$args) { return $GLOBALS['settings']; }
function check($ok) { if (!$ok) throw new Exception('Payment test failed'); }
require __DIR__ . '/../../wordpress/payments.php';
class TestOrder {
    public $customer = 0, $paid = false, $meta = ['_kv_paystack'=>'example'];
    function get_created_via(){return 'kayvogue';}
    function is_paid(){return $this->paid;}
    function get_meta($k){return $this->meta[$k] ?? '';}
    function update_meta_data($k,$v){$this->meta[$k]=$v;}
    function get_currency(){return 'NGN';}
    function get_total(){return '34200';}
    function get_billing_email(){return 'test@example.com';}
    function get_billing_first_name(){return 'Kay';}
    function get_billing_last_name(){return 'Test';}
    function get_customer_id(){return $this->customer;}
    function set_customer_id($id){$this->customer=$id;}
    function save(){}
}
$order = new TestOrder;
$settings = ['enabled'=>'yes','testmode'=>'yes','live_secret_key'=>'sk_live_dummy'];
check(!kv_paystack_key());
$settings['testmode']='no';
check(!!kv_paystack_key());
$valid = ['amount'=>3420000,'currency'=>'NGN','reference'=>'example','status'=>'success',
    'customer'=>['email'=>'test@example.com'],'domain'=>'live','id'=>17];
check(kv_payment_matches($valid,$order));
foreach (['amount'=>34200,'currency'=>'USD','reference'=>'other','status'=>'pending',
    'domain'=>'test','customer'=>['email'=>'other@example.com'],'id'=>null] as $key=>$invalid)
    check(!kv_payment_matches([$key=>$invalid]+$valid,$order));
$created = $mail = 0;
$existing = false;
kv_paid_customer(1);
check(!$created && !$mail);
$order->paid = true;
kv_paid_customer(1);
kv_paid_customer(1);
check($created===1 && $mail===1 && $order->customer===42);
$existing = get_userdata(42);
$order = new TestOrder;
$order->paid = true;
kv_paid_customer(2);
check($created===1 && !$order->customer && $order->get_meta('_kv_claim_customer')===42);
echo "Passed payment validation, guest setup, repeat and existing account checks.\n";
function wp_generate_password($length) { return "dummy"; }
