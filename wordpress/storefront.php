<?php
defined('ABSPATH') || exit;

// Serve the application before WordPress canonical redirects or theme output.
add_action('parse_request', function () {
    $path = wp_parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    if ($path !== '/kayvogue' && strpos($path, '/kayvogue/') !== 0) return;
    if (!in_array($_SERVER['REQUEST_METHOD'], ['GET','HEAD'], true)) {
        status_header(405);
        exit;
    }
    status_header(200);
    nocache_headers();
    header('Content-Type: text/html; charset=UTF-8');
    header('Referrer-Policy: same-origin');
    header('X-Content-Type-Options: nosniff');
    $assets = 'https://kayvoguestore.vercel.app/assets/';
    header("Content-Security-Policy: default-src 'self'; script-src 'self' $assets; style-src 'self' 'unsafe-inline' $assets; img-src 'self' data: blob: https:; font-src 'self' data: $assets; connect-src 'self' $assets; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $html = file_get_contents(__DIR__ . '/store/index.html');
        if (preg_match('~<script [^>]*src="([^"]+\.js)"></script>~', $html, $js) &&
            preg_match('~<link [^>]*href="([^"]+\.css)">~', $html, $css)) {
            $loader = sprintf('<script defer src="%s" data-js="%s" data-css="%s"></script>',
                esc_url(plugins_url('loader.js?v=2.1.0', __FILE__)), esc_attr($js[1]), esc_attr($css[1]));
            $html = str_replace([$js[0],$css[0]], [$loader,''], $html);
        }
        echo $html;
    }
    exit;
}, 0);

function kv_session_cookie($value) {
    setcookie('__Host-kv_customer', $value, [
        'expires'=>$value ? time()+7*DAY_IN_SECONDS : time()-3600,
        'path'=>'/', 'secure'=>true, 'httponly'=>true, 'samesite'=>'Lax'
    ]);
}

add_action('template_redirect', function() {
    if (!isset($_GET['kv_customer'])) return;
    nocache_headers();
    header('X-Content-Type-Options: nosniff');
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' ||
        ($_SERVER['HTTP_ORIGIN'] ?? '') !== untrailingslashit(home_url()) ||
        ($_SERVER['HTTP_X_KV_REQUEST'] ?? '') !== '1' ||
        stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0)
        kv_fail('Invalid storefront request.', 403);

    wp_set_current_user(0);
    try {
        $d = json_decode(file_get_contents('php://input'), true);
        if (!is_array($d)) kv_fail('Invalid request.');
        $action = $d['action'] ?? '';
        if ($action === 'catalog') {
            $rows = get_transient('kv_front_catalog');
            if ($rows === false) {
                $rows = kv_catalog_rows(true);
                if (!is_array($rows)) kv_fail('The catalog is updating.', 503);
                set_transient('kv_front_catalog', $rows, 60);
            }
            wp_send_json_success($rows);
        }
        $d['token'] = $_COOKIE['__Host-kv_customer'] ?? '';
        if ($action === 'session' && !$d['token']) wp_send_json_success(null);
        if ($action === 'logout') kv_session_cookie('');
        if ($action === 'submit' && !empty($d['signedIn']) && !$d['token'])
            kv_fail('Sign in again before submitting.', 401);
        $result = kv_handle_store($d);
        if (in_array($action, ['login','register','reset'], true) && !empty($result['token'])) {
            kv_session_cookie($result['token']);
            unset($result['token']);
        }
        wp_send_json_success($result);
    } catch (Throwable $e) {
        wp_send_json_error(['message'=>'Unable to process this request. Please retry.'], 500);
    }
}, -100);
