<?php
/**
 * Plugin Name: KayVogue Catalog Sync
 * Description: Sends the public WooCommerce catalog to the KayVogue storefront on activation, after edits and every ten minutes via WP-Cron.
 * Version: 2.1.0
 */
defined('ABSPATH') || exit;

function kv_public_photos($product, $local) {
    $images = [];
    $uploads = realpath(wp_get_upload_dir()['basedir']);
    if (!$uploads) return [];
    $ids = array_filter(array_merge([$product->get_image_id()], $product->get_gallery_image_ids()));
    foreach (array_slice($ids, 0, 3) as $id) {
        $file = get_attached_file($id);
        if (!$file) continue;
        $thumb = image_get_intermediate_size($id, 'woocommerce_thumbnail');
        $path = realpath($thumb ? dirname($file) . '/' . basename($thumb['file']) : $file);
        if (!$path || strpos($path, $uploads . DIRECTORY_SEPARATOR) !== 0 || !is_readable($path)) continue;
        $mime = wp_get_image_mime($path);
        if (!in_array($mime, ['image/jpeg','image/png','image/webp'], true) || filesize($path) > 512000) continue;
        if ($local) {
            $images[] = [
                'src'=>wp_make_link_relative(wp_get_attachment_url($id)),
                'thumbnail'=>'/api/catalog-images/' . hash_file('sha256', $path)
            ];
            continue;
        }
        $images[] = ['mime' => $mime, 'bytes' => base64_encode(file_get_contents($path))];
    }
    return $images;
}

function kv_catalog_push() {
    if (!function_exists('wc_get_products')) return 'WooCommerce must be active.';
    if (!is_file(__DIR__ . '/access.php')) return 'Install the private KayVogue package.';
    $site = untrailingslashit(home_url());
    if ($site !== 'https://kayvoguestores.lovestoblog.com') return 'This package is for the KayVogue store only.';
    $products = kv_catalog_rows(false);
    if (!is_array($products)) return $products;
    return kv_publish_rows($site, $products);
}

function kv_catalog_rows($local) {
    $products = [];
    $bytes = 0;
    $page = 1;
    do {
        $batch = wc_get_products(['status'=>'publish', 'limit'=>25, 'page'=>$page++, 'orderby'=>'date', 'order'=>'DESC']);
        foreach ($batch as $p) {
            if (get_post_field('post_password', $p->get_id()) !== '' ||
                !in_array($p->get_catalog_visibility(), ['visible','catalog'], true)) continue;
            if (!$p->is_in_stock() && get_option('woocommerce_hide_out_of_stock_items') === 'yes') continue;
            $cats = [];
            foreach ($p->get_category_ids() as $id) {
                $term = get_term($id, 'product_cat');
                if ($term && !is_wp_error($term)) $cats[] = ['id'=>$id, 'name'=>$term->name, 'slug'=>$term->slug];
            }
            $attributes = [];
            foreach ($p->get_attributes() as $attribute) {
                if (!$attribute->get_visible()) continue;
                $attributes[] = ['name'=>wc_attribute_label($attribute->get_name()), 'options'=>$attribute->get_slugs() ?: []];
            }
            $row = [
                'id'=>$p->get_id(), 'name'=>$p->get_name(), 'slug'=>$p->get_slug(),
                'permalink'=>$p->get_permalink(), 'type'=>$p->get_type(), 'status'=>'publish',
                'price'=>$p->get_price(), 'regular_price'=>$p->get_regular_price(),
                'sale_price'=>$p->get_sale_price(), 'on_sale'=>$p->is_on_sale(),
                'featured'=>$p->is_featured(), 'stock_status'=>$p->get_stock_status(),
                'available'=>$p->is_purchasable() && $p->is_in_stock(),
                'stock'=>$p->managing_stock() ? $p->get_stock_quantity() : null,
                'single'=>$p->is_sold_individually(),
                'average_rating'=>$p->get_average_rating(), 'rating_count'=>$p->get_rating_count(),
                'description'=>wp_strip_all_tags(strip_shortcodes($p->get_description())),
                'short_description'=>wp_strip_all_tags(strip_shortcodes($p->get_short_description())),
                'attributes'=>$attributes, 'categories'=>$cats, 'images'=>kv_public_photos($p, $local)
            ];
            if ($p->is_type('variable')) {
                $row['variations'] = [];
                foreach ($p->get_children() as $child) {
                    $v = wc_get_product($child);
                    if (!$v || $v->get_status() !== 'publish') continue;
                    $attrs = $v->get_attributes();
                    $row['variations'][] = [
                        'id'=>$child, 'color'=>$attrs['color'] ?? $attrs['pa_color'] ?? '',
                        'size'=>$attrs['size'] ?? $attrs['pa_size'] ?? '',
                        'price'=>$v->get_price(), 'available'=>$v->is_in_stock() && $v->is_purchasable(),
                        'stock'=>$v->managing_stock() ? max(0, $v->get_stock_quantity() - wc_get_held_stock_quantity($v)) : null,
                        'single'=>$v->is_sold_individually()
                    ];
                }
            }
            $bytes += strlen(wp_json_encode($row));
            if ($bytes > 19000000) return 'Catalog is too large. Reduce the WooCommerce thumbnail dimensions.';
            $products[] = $row;
        }
    } while (count($batch) === 25);

    return $products;
}

function kv_publish_rows($site, $products) {
    $response = wp_remote_post('https://kayvogue-api.onrender.com/api/catalog-sync', [
        'timeout'=>55, 'redirection'=>0, 'sslverify'=>true,
        'headers'=>['Authorization'=>require __DIR__ . '/access.php', 'Content-Type'=>'application/json'],
        'body'=>wp_json_encode(['site'=>$site, 'products'=>$products,
            'currency'=>get_woocommerce_currency(), 'paystack'=>(bool)kv_paystack_key()])
    ]);
    if (is_wp_error($response)) return 'Sync failed: ' . $response->get_error_message();
    $status = wp_remote_retrieve_response_code($response);
    $result = json_decode(wp_remote_retrieve_body($response), true);
    if ($status !== 200 || !isset($result['products'], $result['images'])) return 'Sync failed. HTTP ' . intval($status);
    return sprintf('Synced %d products and %d images.', $result['products'], $result['images']);
}

function kv_run_sync() {
    if (get_transient('kv_pushing')) return;
    set_transient('kv_pushing', 1, 120);
    try {
        update_option('kv_sync_status', current_time('mysql') . ' — ' . kv_catalog_push(), false);
    } finally {
        delete_transient('kv_pushing');
    }
}
add_filter('cron_schedules', function($schedules) {
    $schedules['kv_ten_minutes'] = ['interval'=>600, 'display'=>'Every ten minutes'];
    return $schedules;
});
add_action('kv_sync_tick', 'kv_run_sync');
add_action('kv_sync_change', 'kv_run_sync');
add_action('update_option_woocommerce_paystack_settings', 'kv_queue_sync');
register_activation_hook(__FILE__, function() {
    if (!wp_next_scheduled('kv_sync_tick')) wp_schedule_event(time(), 'kv_ten_minutes', 'kv_sync_tick');
    kv_run_sync();
});
register_deactivation_hook(__FILE__, function() {
    wp_clear_scheduled_hook('kv_sync_tick');
    wp_clear_scheduled_hook('kv_sync_change');
});
function kv_queue_sync() {
    delete_transient('kv_front_catalog');
    if (!wp_next_scheduled('kv_sync_change')) wp_schedule_single_event(time()+5, 'kv_sync_change');
}
foreach (['woocommerce_update_product','woocommerce_new_product','woocommerce_delete_product',
          'woocommerce_trash_product','woocommerce_product_set_stock','woocommerce_variation_set_stock',
          'edited_product_cat','delete_product_cat'] as $event) add_action($event, 'kv_queue_sync');
add_action('admin_menu', function() {
    add_management_page('KayVogue Sync', 'KayVogue Sync', 'manage_woocommerce', 'kayvogue-sync', function() {
        if (!current_user_can('manage_woocommerce')) return;
        if (isset($_POST['kv_sync'])) {
            check_admin_referer('kv_sync');
            kv_run_sync();
        }
        echo '<div class="wrap"><h1>KayVogue Sync</h1><p>' . esc_html(get_option('kv_sync_status','Waiting for the first sync.')) . '</p>';
        echo '<form method="post">';
        wp_nonce_field('kv_sync');
        submit_button('Sync now', 'primary', 'kv_sync');
        echo '</form></div>';
    });
});
require_once __DIR__ . '/customer.php';
require_once __DIR__ . '/storefront.php';
