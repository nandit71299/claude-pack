---
name: wordpress
department: web-development
description: Guides the AI agent in building, reviewing, and refactoring WordPress code across two distinct contexts — classic PHP theme/plugin development, and headless WordPress used purely as a content API for a React/Next.js frontend.
tags: [wordpress, php, cms, theme, plugin, headless, rest-api, wpgraphql]
---

# WordPress Skill

## Purpose
Give the AI agent authoritative, project-specific knowledge of how to write, review, and refactor WordPress code — whether that's classic PHP theme/plugin development against the Plugin API and template hierarchy, or a headless setup where WordPress only exposes content via REST or WPGraphQL to a separate frontend — without needing to ask which of the two applies.

## When to use
Load this skill when a task involves any of the following:
- Creating or modifying a WordPress theme's template files, `functions.php`, or `inc/` includes
- Creating or modifying a WordPress plugin's main file or `includes/` classes
- Registering hooks (`add_action`/`add_filter`), custom post types, meta fields, or shortcodes
- Enqueuing scripts/styles, handling forms/AJAX, or querying data via `WP_Query`/`$wpdb`
- Exposing or consuming WordPress content through the REST API (`wp-json/wp/v2/*`) or WPGraphQL in a headless setup
- Reviewing a PR that touches any of the above

## Instructions

### Stack detection
Detect which of the two WordPress contexts actually applies before applying anything below — never assume, and never force one context's rules onto the other:
- **Classic theme/plugin development** — look for:
  - A `style.css` with a WordPress theme header comment block (a `/* Theme Name: ... */` block at the top of the file), typically under a `wp-content/themes/<theme>/` path, or
  - A plugin's main PHP file with a `Plugin Name:` header comment block, typically under a `wp-content/plugins/<plugin>/` path.
  - If either signal is present, this is **classic theme/plugin development** — apply the PHP-context sections below (Reusability, Hooks discipline, Data access, Enqueuing assets, Security basics).
- **Headless WordPress** — look for:
  - A decoupled frontend in this repo (React/Next.js — the same signals the `frontend` module uses: `package.json` with `react`/`next`, a `src/` or `app/` tree) whose data-fetching code calls `wp-json/wp/v2/*` REST endpoints or a WPGraphQL endpoint (commonly `/graphql`), with no WordPress theme template files rendering the actual UI.
  - WordPress itself may be reduced to a content-only backend and may not even live in this repo — in that case, only the REST/GraphQL consumption code that exists in THIS repo is what gets audited; don't go looking for a WordPress install that isn't here.
  - If this signal is present, this is **headless WordPress** — apply the Headless WordPress section below, and defer everything about rendering/UI to the `frontend` module.
- **Neither matches** — say so explicitly in any review or audit rather than forcing either context's rules onto a codebase that isn't actually WordPress, or isn't actually headless.
- A single repo is normally only one of these two contexts. If a repo genuinely contains both (rare — e.g. a classic theme also backing a headless REST consumer elsewhere in the same monorepo), apply both sections to their respective files and call that out rather than picking one silently.

### Reusability and modular structure (classic PHP context)
- **Reuse before you build.** Before adding a new template, hook callback, or helper function, check whether an equivalent already exists in `inc/` or `includes/`. Extend or reuse it rather than writing a near-duplicate.
- **Template parts over copy-paste.** Reusable template fragments (a card, a header, a loop) are extracted into `template-parts/` and pulled in with `get_template_part( 'template-parts/content', 'card' )` — never copy-pasted HTML/PHP duplicated across `single.php`, `archive.php`, `page.php`, etc. If the same markup shows up in two template files, that's the signal to extract it, not a reason to keep both copies "in sync" by hand.
- **`functions.php` is a loader, not a dumping ground.** A theme's custom functionality is organized into separate included files under `inc/` — e.g. `inc/custom-post-types.php`, `inc/enqueue.php`, `inc/theme-support.php`, `inc/customizer.php` — each `require`d from `functions.php`. `functions.php` itself should read like a table of contents (a handful of `require get_template_directory() . '/inc/....php';` lines), not contain hundreds of lines of hooks and helper functions inlined directly.
- **Plugins: one class per file.** A plugin's classes live one-per-file under `includes/`, following PSR-4-ish naming (`includes/class-order-exporter.php` defining `class Order_Exporter`), autoloaded or explicitly `require`d from the plugin's main file. Never one sprawling `my-plugin.php` containing every class and every hook registration the plugin needs.

### Hooks discipline (classic PHP context)
- **Every `add_action`/`add_filter` callback is a named function or method** — never an anonymous closure defined inline for anything beyond a couple of trivial lines. A closure registered as a hook callback can't be unhooked with `remove_action`/`remove_filter` (there's no reference to pass) and is much harder to trace in a debugger or a `grep`.
  - Anti-pattern: `add_action( 'wp_enqueue_scripts', function() { wp_enqueue_style( 'theme-style', get_stylesheet_uri() ); } );`
  - Correct: `add_action( 'wp_enqueue_scripts', 'mytheme_enqueue_assets' );` with `function mytheme_enqueue_assets() { ... }` defined in `inc/enqueue.php`.
- **Specify priority and `$accepted_args` explicitly whenever the callback needs them.** `add_filter( 'the_content', 'mytheme_filter_content', 20, 2 )` — if the callback signature takes more than the default one argument, the fourth parameter (`$accepted_args`) must be set, or WordPress silently passes only the first argument and the callback breaks in a way that's easy to miss in testing. Don't leave priority/args to the silently-correct defaults when the callback actually depends on non-default values.

### Data access (classic PHP context)
- **Use WordPress's own APIs first.** `WP_Query`, `get_posts()`, `get_post_meta()`/`update_post_meta()`, and the options API (`get_option()`/`update_option()`) cover the overwhelming majority of data-access needs — use them instead of raw `$wpdb` queries for anything they already support.
- **Raw `$wpdb` is a last resort, and when used it MUST be parameterized.** `$wpdb->prepare()` with placeholders (`%d`, `%s`, `%f`) is mandatory for any raw SQL that includes a variable. A raw interpolated query — `$wpdb->query( "DELETE FROM {$wpdb->prefix}orders WHERE id = $id" )` — is a SQL-injection vulnerability, full stop, the same severity as the equivalent rule in the `database` module. There is no acceptable justification for skipping `prepare()` when a variable enters the query string.

### Enqueuing assets (classic PHP context)
- **Scripts and styles are always registered via `wp_enqueue_script()`/`wp_enqueue_style()`**, hooked to `wp_enqueue_scripts` (front end) or `admin_enqueue_scripts` (admin), with correct dependency arrays and version strings (`filemtime( get_stylesheet_directory() . '/style.css' )` or the theme version, not a hardcoded stale number that never busts cache).
- **Never a raw `<script src="...">` or `<link rel="stylesheet" href="...">` hardcoded into a template file.** This bypasses WordPress's dependency management entirely — it can load a script before its dependency (e.g. before jQuery), load the same asset twice if another plugin also enqueues it, or skip cache-busting via the version string.

### Security basics (classic PHP context)
- **Nonces on every form/AJAX handler.** Any handler that acts on submitted data — a settings form, a custom AJAX action (`wp_ajax_*`) — verifies a nonce via `wp_verify_nonce()` or `check_admin_referer()` before doing anything with the submitted data. No nonce check means no protection against CSRF, regardless of how trivial the action looks.
- **Sanitize in, escape out.** User-supplied data (`$_POST`, `$_GET`, `$_REQUEST`) is sanitized immediately on the way in — `sanitize_text_field()`, `sanitize_email()`, `absint()`, etc., matched to the expected data type — and escaped again at the point of output — `esc_html()` for text nodes, `esc_attr()` for HTML attributes, `esc_url()` for URLs. Never trust `$_POST`/`$_GET` directly in a template or echo it back unescaped, even if it was sanitized on the way in — sanitizing on input and escaping on output are two separate, both-required steps, not substitutes for each other.

### Headless WordPress context
- WordPress's role is reduced to content modeling and API exposure — nothing about rendering or UI belongs in this module; that's entirely the `frontend` module's territory (React/Next.js conventions).
- **Content modeling.** Custom post types and fields are registered via `register_post_type()`/`register_meta()`, or via a plugin like Advanced Custom Fields — either way, register them once, in one place (e.g. `inc/custom-post-types.php` or an ACF field-group export checked into version control), not scattered ad hoc.
- **Exposing fields through the API.** A custom field only shows up in REST/GraphQL responses if it's explicitly exposed: `register_rest_field()` for the REST API, or the plugin's own field-registration hook for WPGraphQL (e.g. ACF's `graphql_register_types` or `register_graphql_field()`). A field that exists in the database but isn't registered for API exposure is invisible to the frontend — don't assume it "just comes through."
- **Request only what the frontend needs.** This mirrors the "query only what's needed" principle used throughout this repo (the `frontend` module's TanStack Query conventions, the `database` module's explicit-`select` rule): REST requests narrow the response with the `_fields` param (`/wp-json/wp/v2/posts?_fields=id,title,excerpt`) instead of pulling the full default response shape; WPGraphQL queries use explicit field selection, never a query that requests every field "just in case" the frontend needs it later.
- **Auth for protected data uses WordPress's own mechanisms** — Application Passwords (built into WordPress core since 5.6) or a dedicated JWT authentication plugin. Never basic auth with a stored plaintext password baked into frontend code or an env file — that's a credential-leak risk the moment the frontend bundle or repo is exposed.

### Keeping the codebase clean
- **Classic context**: when a template, hook, custom post type, or enqueued asset is removed, remove its registration/hook attachment (`add_action`/`add_filter` call), the callback function itself if nothing else uses it, and any now-dead helper function in the same change. Don't leave an orphaned `function mytheme_old_widget() {}` around with nothing calling it.
- **Headless context**: when a custom field or post type is removed from the WordPress side, remove its REST/GraphQL field registration in the same change. Note explicitly that this module can only flag and fix the WordPress-side half of that cleanup — the frontend's corresponding query (a GraphQL field selection or a REST `_fields` entry referencing the now-gone field) lives outside this module's scope and needs updating too, via the `frontend` module.

## Examples

### Classic theme: fixing an inline closure hook, an interpolated `$wpdb` query, and an unprotected form handler

**Before — anti-pattern to eliminate:**

```php
// functions.php  (OLD — do not write this)

// Inline closure hook — can't be unhooked, hard to trace
add_action( 'wp_enqueue_scripts', function() {
    wp_enqueue_style( 'theme-style', get_stylesheet_uri() );
});

// Raw interpolated $wpdb query — SQL-injection vulnerability
function mytheme_get_orders_for_customer( $customer_id ) {
    global $wpdb;
    return $wpdb->get_results(
        "SELECT * FROM {$wpdb->prefix}orders WHERE customer_id = $customer_id"
    );
}

// Form handler with no nonce check, echoing unescaped user input
add_action( 'admin_post_mytheme_save_note', 'mytheme_save_note' );
function mytheme_save_note() {
    update_option( 'mytheme_note', $_POST['note'] );
    echo '<p>Saved: ' . $_POST['note'] . '</p>';
}
```

This registers an unhookable inline closure, builds a query vulnerable to SQL injection, and processes a form with no CSRF protection while echoing raw user input back unescaped.

**After — correct pattern:**

```php
// inc/enqueue.php — named hook callback
add_action( 'wp_enqueue_scripts', 'mytheme_enqueue_assets' );
function mytheme_enqueue_assets() {
    wp_enqueue_style(
        'theme-style',
        get_stylesheet_uri(),
        array(),
        filemtime( get_stylesheet_directory() . '/style.css' )
    );
}

// inc/data.php — parameterized query via $wpdb->prepare()
function mytheme_get_orders_for_customer( $customer_id ) {
    global $wpdb;
    return $wpdb->get_results(
        $wpdb->prepare(
            "SELECT id, status, total FROM {$wpdb->prefix}orders WHERE customer_id = %d",
            $customer_id
        )
    );
}

// inc/forms.php — nonce-verified handler, sanitize in / escape out
add_action( 'admin_post_mytheme_save_note', 'mytheme_save_note' );
function mytheme_save_note() {
    check_admin_referer( 'mytheme_save_note_action', 'mytheme_save_note_nonce' );

    $note = sanitize_text_field( wp_unslash( $_POST['note'] ?? '' ) );
    update_option( 'mytheme_note', $note );

    echo '<p>Saved: ' . esc_html( $note ) . '</p>';
}
```

Why it's structured this way:
- The enqueue callback is a named function in `inc/enqueue.php`, so it can be unhooked or traced, and it passes a real version string for cache-busting instead of hardcoding one.
- The `$wpdb` query uses `->prepare()` with a `%d` placeholder — the customer ID can never be used to inject SQL, no matter what's passed in — and selects explicit columns instead of `SELECT *`.
- The form handler verifies a nonce before touching `$_POST`, sanitizes the incoming value with `sanitize_text_field()` (plus `wp_unslash()`, since WordPress adds slashes to superglobals), and escapes it again with `esc_html()` at the point of output — sanitize-in and escape-out are both present, neither substituting for the other.

## Notes
- This module covers two genuinely different contexts — classic PHP theme/plugin development and headless WordPress — always run Stack detection first and apply only the section that matches; don't force PHP-context rules (hooks discipline, enqueuing, `$wpdb`) onto a headless setup where WordPress is just a content API, and don't apply the headless section's REST/GraphQL field-exposure rules to a classic theme that has no decoupled frontend.
- Headless WordPress pairs directly with the `frontend` module: this module covers making sure the right data is modeled and exposed efficiently on the WordPress side; everything about how that data is fetched, cached, and rendered in React/Next.js belongs to `frontend`, not duplicated here.
