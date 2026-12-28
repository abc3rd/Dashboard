// A made-up shop page, messy on purpose (menus, scripts, styles, a cookie bar,
// a tracker, a long footer) so the first tap shows what stripping removes.
// It is not a real business. The page says so in its own heading.
export const SAMPLE_URL = 'https://example.com/maple-street-hardware/hours';

export const SAMPLE_QUESTION = {
  en: 'When are they open on Saturday?',
  es: '¿A qué hora abren el sábado?',
};

export const SAMPLE_HTML = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Hours and directions | Maple Street Hardware (sample page)</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/assets/theme.min.css?v=88213"><link rel="preload" as="font" href="/fonts/inter-var.woff2">
<style>
:root{--brand:#0b5d3b;--ink:#1b1b1b;--muted:#6b7280;--line:#e5e7eb}
body{margin:0;font:16px/1.5 Inter,system-ui,sans-serif;color:var(--ink)}
.nav{display:flex;gap:18px;padding:14px 20px;border-bottom:1px solid var(--line)}
.nav a{color:var(--ink);text-decoration:none}.nav a:hover{color:var(--brand)}
.hero{padding:42px 20px;background:linear-gradient(135deg,#eaf7f0,#fff)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;padding:20px}
.card{border:1px solid var(--line);border-radius:12px;padding:16px}
.cookie{position:fixed;bottom:0;left:0;right:0;background:#111;color:#fff;padding:14px 20px}
.footer{background:#f6f7f8;color:var(--muted);padding:28px 20px;font-size:14px}
@media (max-width:640px){.nav{flex-wrap:wrap}.hero{padding:28px 16px}}
</style>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-SAMPLE0000',{anonymize_ip:true,send_page_view:true});</script>
<script>(function(w,d,s){var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://example.com/pixel.js?id=000000';f.parentNode.insertBefore(j,f)})(window,document,'script');</script>
<script type="application/ld+json">{"@context":"https://schema.org","@type":"HardwareStore","name":"Maple Street Hardware (sample)","url":"https://example.com/maple-street-hardware"}</script>
</head><body>
<div class="cookie" role="dialog" aria-label="Cookies">We use cookies to remember your cart and to measure visits. <button>Accept all</button> <button>Only needed</button> <a href="/cookies">Cookie settings</a></div>
<header><nav class="nav" aria-label="Main"><a href="/">Home</a><a href="/shop">Shop</a><a href="/shop/paint">Paint</a><a href="/shop/tools">Tools</a><a href="/shop/garden">Lawn and garden</a><a href="/rentals">Rentals</a><a href="/services">Key cutting and repairs</a><a href="/weekly-ad">Weekly ad</a><a href="/rewards">Rewards</a><a href="/account">My account</a><a href="/cart">Cart (0)</a></nav></header>
<div class="hero"><p>Free local delivery on orders over $50. Sign up for texts and get 10% off your next visit.</p><form><input type="email" placeholder="Email address"><button>Sign me up</button></form></div>
<main>
<h1>Hours and directions</h1>
<p>Maple Street Hardware is a sample shop made up for this demonstration. It is not a real business.</p>
<h2>Store hours</h2>
<table><tr><th>Day</th><th>Hours</th></tr>
<tr><td>Monday to Friday</td><td>7:30 am to 6:00 pm</td></tr>
<tr><td>Saturday</td><td>8:00 am to 2:00 pm</td></tr>
<tr><td>Sunday</td><td>Closed</td></tr></table>
<p>The rental counter closes 30 minutes before the store. Holiday hours are posted on the front door one week ahead.</p>
<h2>Where to find us</h2>
<p>We are at 100 Maple Street, on the corner by the water tower. Park in the lot behind the building; the back door opens straight into the lumber aisle.</p>
<h2>Before you drive over</h2>
<p>Propane exchange and key cutting are available any time the store is open. Blade sharpening is dropped off before noon and ready the next business day.</p>
</main>
<aside class="grid"><div class="card"><h3>This week's deals</h3><p>Deck stain, 2 for $40.</p><a href="/weekly-ad">See all deals</a></div><div class="card"><h3>Rewards members</h3><p>Earn a point for every dollar.</p><a href="/rewards">Join free</a></div><div class="card"><h3>Now hiring</h3><p>Weekend cashiers wanted.</p><a href="/careers">Apply</a></div><div class="card"><h3>Follow us</h3><a href="https://example.com/social/a">Photos</a> <a href="https://example.com/social/b">Videos</a> <a href="https://example.com/social/c">Updates</a></div></aside>
<footer class="footer"><p>Shop: <a href="/shop/paint">Paint</a> | <a href="/shop/tools">Tools</a> | <a href="/shop/plumbing">Plumbing</a> | <a href="/shop/electrical">Electrical</a> | <a href="/shop/garden">Lawn and garden</a> | <a href="/shop/seasonal">Seasonal</a></p><p>Help: <a href="/returns">Returns</a> | <a href="/shipping">Shipping</a> | <a href="/contact">Contact us</a> | <a href="/faq">Questions</a> | <a href="/accessibility">Accessibility</a></p><p>Legal: <a href="/privacy">Privacy policy</a> | <a href="/terms">Terms of use</a> | <a href="/cookies">Cookie settings</a> | <a href="/do-not-sell">Your privacy choices</a></p><p>Copyright 2026 Maple Street Hardware (sample). All rights reserved. Prices and offers shown are examples only.</p></footer>
<script src="/assets/vendor.bundle.min.js?v=88213" defer></script><script src="/assets/app.min.js?v=88213" defer></script>
<script>document.addEventListener('DOMContentLoaded',function(){var b=document.querySelectorAll('.cookie button');for(var i=0;i<b.length;i++){b[i].addEventListener('click',function(){document.querySelector('.cookie').style.display='none'})}});</script>
</body></html>`;
