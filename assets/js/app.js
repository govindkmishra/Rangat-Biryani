/* Rangat Biryani — storefront behaviour: menu render, cart, WhatsApp checkout */
(function () {
  "use strict";

  var PHONE = "919870543242";
  var STORE_KEY = "rangat_cart_v4";
  var MENU = window.RANGAT_MENU;

  var ICONS = {
    noodles: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 22h32c0 9-7 16-16 16S8 31 8 22Z"/><path d="M14 22V9M20 22V7M26 22V8M32 22V10"/><path d="M6 40h36"/></svg>',
    cheese: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M6 34 30 12h12v22H6Z"/><circle cx="16" cy="28" r="2.4"/><circle cx="26" cy="24" r="2"/><circle cx="34" cy="29" r="1.8"/></svg>',
    kebab: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M10 40 38 8"/><rect x="14" y="18" width="9" height="16" rx="4.5" transform="rotate(41 18 26)"/><rect x="24" y="8" width="9" height="16" rx="4.5" transform="rotate(41 28 16)"/></svg>',
    curry: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M8 22h32v4a14 14 0 0 1-14 14h-4A14 14 0 0 1 8 26v-4Z"/><path d="M40 24h4a4 4 0 0 1 0 8h-4"/><path d="M18 14c0-3 3-3 3-6M27 14c0-3 3-3 3-6"/></svg>',
    rice: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 28c0-8 8-14 18-14s18 6 18 14"/><path d="M4 30h40a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z"/><path d="M18 20c1-2 3-3 5-3M26 22c1-2 3-2 4-3"/></svg>',
    omelette: '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M8 28c-2-9 6-16 16-16s18 5 16 14c-1 7-9 10-16 9s-15-2-16-7Z"/><circle cx="21" cy="24" r="5"/><path d="M32 22h.01"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>'
  };

  /* ---------- state ---------- */
  var cart = {};
  try { cart = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (e) { cart = {}; }
  var activeTab = "all";

  var byId = {};
  MENU.sections.forEach(function (s) { s.items.forEach(function (i) { byId[i.id] = i; }); });
  /* A cart saved on an earlier visit keeps its items but always takes today's price. */
  Object.keys(cart).forEach(function (k) { if (byId[k]) cart[k].price = byId[k].price; });

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(cart)); } catch (e) {}
  }
  function money(n) { return "₹" + n.toLocaleString("en-IN"); }
  function el(id) { return document.getElementById(id); }

  /* ---------- render menu ---------- */
  function pictureHTML(item) {
    if (item.img) return '<div class="pic"><img src="' + item.img + '" alt="' + item.name.replace(/"/g, "") + '" loading="lazy" decoding="async" width="900" height="600"></div>';
    return '<div class="pic drawn">' + (ICONS[item.icon] || ICONS.curry) + "</div>";
  }

  function flagClass(tag) {
    var t = (tag || "").toLowerCase();
    if (t.indexOf("popular") > -1) return "pop";
    if (t.indexOf("family") > -1) return "fam";
    if (t.indexOf("bulk") > -1) return "bulk";
    if (t.indexOf("chef") > -1) return "chef";
    return "must";
  }

  function cardHTML(item, compact) {
    var q = cart[item.id] ? cart[item.id].qty : 0;
    return (
      '<article class="card' + (compact ? " mini" : "") + '" data-id="' + item.id + '" data-q="' + q + '">' +
        pictureHTML(item) +
        (item.tag ? '<div class="flags"><span class="flag ' + flagClass(item.tag) + '">' + item.tag + "</span></div>" : "") +
        '<div class="body">' +
          "<h3><span class=\"mark" + (item.veg ? " veg" : "") + "\" title=\"" + (item.veg ? "Vegetarian" : "Non-vegetarian") + "\"></span>" + item.name + "</h3>" +
          (item.desc ? '<p class="desc">' + item.desc + "</p>" : "") +
          (item.note ? '<p class="desc">' + item.note + "</p>" : "") +
          '<div class="foot">' +
            '<div class="price"><div class="amt"><em>₹</em>' + item.price + "</div>" +
              (item.serves ? '<div class="serves">' + item.serves + "</div>" : "") +
            "</div>" +
            '<button class="add" data-add="' + item.id + '">Add +</button>' +
            '<div class="step"><button data-dec="' + item.id + '" aria-label="Remove one">−</button>' +
              '<span class="n">' + q + "</span>" +
              '<button data-inc="' + item.id + '" aria-label="Add one">+</button></div>' +
          "</div>" +
        "</div>" +
      "</article>"
    );
  }

  function renderMenu() {
    var grid = el("grid");
    /* Add-ons are an upsell, not a browse category — they only surface at checkout. */
    var browsable = MENU.sections.filter(function (s) { return s.id !== "addons"; });
    var sections = activeTab === "all" ? browsable : browsable.filter(function (s) { return s.id === activeTab; });
    grid.innerHTML = sections.map(function (s) {
      var head =
        '<div class="rule"><span class="txt">' + s.name + "</span>" +
        '<span class="l"></span><span class="sub">' + s.kicker + "</span></div>";
      return head + s.items.map(function (i) { return cardHTML(i, !!s.compact); }).join("");
    }).join("");
    bind(grid);
    syncCart();
  }

  function bind(scope) {
    scope.querySelectorAll("[data-add]").forEach(function (b) {
      b.addEventListener("click", function () { inc(b.getAttribute("data-add")); toast("Added to your darbar"); });
    });
    scope.querySelectorAll("[data-inc]").forEach(function (b) {
      b.addEventListener("click", function () { inc(b.getAttribute("data-inc")); });
    });
    scope.querySelectorAll("[data-dec]").forEach(function (b) {
      b.addEventListener("click", function () { dec(b.getAttribute("data-dec")); });
    });
  }

  /* ---------- cart ---------- */
  function inc(id) {
    var m = byId[id];
    if (!m) return;
    if (!cart[id]) cart[id] = { id: id, name: m.name, price: m.price, img: m.img || "", icon: m.icon || "", qty: 0 };
    cart[id].qty += 1;
    save(); paintCard(id); syncCart();
  }
  function dec(id) {
    if (!cart[id]) return;
    cart[id].qty -= 1;
    if (cart[id].qty <= 0) delete cart[id];
    save(); paintCard(id); syncCart();
  }
  function paintCard(id) {
    document.querySelectorAll('[data-id="' + id + '"]').forEach(function (c) {
      var q = cart[id] ? cart[id].qty : 0;
      c.setAttribute("data-q", q);
      var n = c.querySelector(".step .n");
      if (n) n.textContent = q;
    });
  }

  function subtotal() {
    return Object.keys(cart).reduce(function (s, k) { return s + cart[k].qty * cart[k].price; }, 0);
  }
  function count() {
    return Object.keys(cart).reduce(function (s, k) { return s + cart[k].qty; }, 0);
  }

  function syncCart() {
    var n = count(), sub = subtotal();
    var fab = el("fab");
    fab.classList.toggle("on", n > 0);
    el("fabCount").textContent = n;
    el("fabTotal").textContent = money(sub);

    var lines = el("lines");
    var items = Object.keys(cart).map(function (k) { return cart[k]; });

    if (!items.length) {
      lines.innerHTML =
        '<div class="empty">' + ICONS.bag.replace('viewBox', 'width="56" height="56" viewBox') +
        "<div><strong>Your darbar is empty</strong>Add a Solo Rangat or a Nawab’s Feast to begin.</div></div>";
      el("totals").style.display = "none";
      el("place").style.display = "none";
      el("cartNote").style.display = "none";
      el("cartAddons").innerHTML = "";
      return;
    }

    lines.innerHTML = items.map(function (i) {
      var pic = i.img
        ? '<div class="pic"><img src="' + i.img + '" alt="" loading="lazy" decoding="async"></div>'
        : '<div class="pic">' + (ICONS[i.icon] || ICONS.curry) + "</div>";
      return (
        '<div class="line">' + pic +
          '<div class="i"><h4>' + i.name + "</h4>" +
          '<div class="p">' + money(i.price) + " × " + i.qty + " = " + money(i.price * i.qty) + "</div></div>" +
          '<div class="ctr"><button data-cdec="' + i.id + '" aria-label="Remove one">−</button>' +
          '<span class="n">' + i.qty + "</span>" +
          '<button data-cinc="' + i.id + '" aria-label="Add one">+</button></div>' +
        "</div>"
      );
    }).join("");

    lines.querySelectorAll("[data-cinc]").forEach(function (b) {
      b.addEventListener("click", function () { inc(b.getAttribute("data-cinc")); });
    });
    lines.querySelectorAll("[data-cdec]").forEach(function (b) {
      b.addEventListener("click", function () { dec(b.getAttribute("data-cdec")); });
    });

    el("totals").style.display = "flex";
    el("place").style.display = "flex";
    el("cartNote").style.display = "block";
    renderCartAddons();
    el("sub").textContent = money(sub);
    el("grand").textContent = money(sub);
    el("minNote").textContent = sub >= 199
      ? "Your order qualifies for the 25% first-order discount (no upper limit; not on combos, which are already at a reduced price), applied at checkout."
      : "Add " + money(199 - sub) + " more to unlock 25% off your first order.";
  }

  /* exposed so checkout.js can read and clear the cart */
  window.Rangat = {
    cart: cart,
    subtotal: subtotal,
    count: count,
    money: money,
    addById: function (id) { inc(id); },
    removeById: function (id) { dec(id); },
    clearCart: function () {
      Object.keys(cart).forEach(function (k) { delete cart[k]; });
      save();
      document.querySelectorAll("[data-q]").forEach(function (c) {
        c.setAttribute("data-q", 0);
        var n = c.querySelector(".step .n");
        if (n) n.textContent = 0;
      });
      syncCart();
    }
  };

  /* Add-ons live only in the cart and at checkout, never in the browse menu. */
  function renderCartAddons() {
    var host = el("cartAddons");
    if (!host) return;
    var sec = null;
    MENU.sections.forEach(function (s) { if (s.id === "addons") sec = s; });
    if (!sec) { host.innerHTML = ""; return; }

    host.innerHTML =
      '<div class="addons">' +
        '<div class="addons-h"><b>Add-Ons</b><span>' + sec.items.length + ' items</span></div>' +
        '<ul class="addon-list">' + sec.items.map(function (i) {
          var q = cart[i.id] ? cart[i.id].qty : 0;
          return '<li class="addon-li' + (q ? " has" : "") + '" data-id="' + i.id + '">' +
            (i.img
              ? '<img src="' + i.img + '" alt="" loading="lazy" decoding="async" />'
              : '<span class="addon-ph"></span>') +
            '<span class="addon-txt"><span class="addon-n">' + i.name + "</span>" +
              (i.note ? '<span class="addon-note">' + i.note + "</span>" : "") + "</span>" +
            '<span class="addon-p">' + money(i.price) + "</span>" +
            (q
              ? '<span class="addon-step">' +
                  '<button data-cadec="' + i.id + '" aria-label="Remove one ' + i.name + '">−</button>' +
                  '<span class="addon-q">' + q + "</span>" +
                  '<button data-caadd="' + i.id + '" aria-label="Add another ' + i.name + '">+</button>' +
                "</span>"
              : '<button class="addon-add" data-caadd="' + i.id + '" aria-label="Add ' + i.name + '">Add</button>') +
          "</li>";
        }).join("") + "</ul>" +
      "</div>";

    host.querySelectorAll("[data-caadd]").forEach(function (b) {
      b.addEventListener("click", function () { inc(b.getAttribute("data-caadd")); });
    });
    host.querySelectorAll("[data-cadec]").forEach(function (b) {
      b.addEventListener("click", function () { dec(b.getAttribute("data-cadec")); });
    });
  }

  /* ---------- drawer + checkout ---------- */
  var drawer = el("drawer"), modal = el("modal");
  el("fab").addEventListener("click", function () { drawer.classList.add("open"); });
  drawer.addEventListener("click", function (e) {
    if (e.target.hasAttribute("data-close")) drawer.classList.remove("open");
  });
  modal.addEventListener("click", function (e) {
    if (e.target.hasAttribute("data-close")) modal.classList.remove("open");
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { drawer.classList.remove("open"); modal.classList.remove("open"); }
  });

  el("place").addEventListener("click", function () {
    if (!Object.keys(cart).length) return;
    drawer.classList.remove("open");
    window.RangatCheckout.open();
  });

  /* ---------- hero carousel ---------- */
  (function () {
    var slides = [].slice.call(document.querySelectorAll("#slides .slide"));
    if (slides.length < 2) return;
    var dotsBox = el("slideDots"), idx = 0, timer = null;
    var DWELL = 6000;

    dotsBox.innerHTML = slides.map(function (s, i) {
      return '<button class="dot' + (i ? "" : " on") + '" data-dot="' + i + '" role="tab" aria-label="Slide ' + (i + 1) + '"></button>';
    }).join("");
    var dots = [].slice.call(dotsBox.children);

    var heroEl = document.getElementById("top");
    function show(n) {
      idx = (n + slides.length) % slides.length;
      slides.forEach(function (s, i) { s.classList.toggle("on", i === idx); });
      dots.forEach(function (d, i) { d.classList.toggle("on", i === idx); });
      heroEl.classList.toggle("editorial", !slides[idx].classList.contains("banner"));
    }
    function go(n) { show(n); restart(); }
    function restart() {
      clearInterval(timer);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        timer = setInterval(function () { show(idx + 1); }, DWELL);
      }
    }

    el("slidePrev").addEventListener("click", function () { go(idx - 1); });
    el("slideNext").addEventListener("click", function () { go(idx + 1); });
    dots.forEach(function (d) {
      d.addEventListener("click", function () { go(+d.getAttribute("data-dot")); });
    });

    var host = el("slides");
    host.addEventListener("mouseenter", function () { clearInterval(timer); });
    host.addEventListener("mouseleave", restart);
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) clearInterval(timer); else restart();
    });

    /* swipe */
    var x0 = null;
    host.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    host.addEventListener("touchend", function (e) {
      if (x0 == null) return;
      var dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 45) go(dx < 0 ? idx + 1 : idx - 1);
      x0 = null;
    }, { passive: true });

    show(0);
    restart();
  })();

  /* ---------- tabs ---------- */
  var tabsEl = el("tabs"), tPrev = el("tabPrev"), tNext = el("tabNext");
  var tabWrap = tabsEl.parentNode;
  function syncArrows() {
    var over = tabsEl.scrollWidth - tabsEl.clientWidth;
    var scrolls = over > 8;
    tabWrap.classList.toggle("no-scroll", !scrolls);
    if (!scrolls) { tPrev.classList.remove("show"); tNext.classList.remove("show"); return; }
    tPrev.classList.toggle("show", tabsEl.scrollLeft > 4);
    tNext.classList.toggle("show", tabsEl.scrollLeft < over - 4);
  }
  function nudge(dir) { tabsEl.scrollBy({ left: dir * Math.round(tabsEl.clientWidth * 0.7), behavior: "smooth" }); }
  tPrev.addEventListener("click", function () { nudge(-1); });
  tNext.addEventListener("click", function () { nudge(1); });
  tabsEl.addEventListener("scroll", syncArrows, { passive: true });
  window.addEventListener("resize", syncArrows);
  window.addEventListener("load", syncArrows);
  if (window.ResizeObserver) new ResizeObserver(syncArrows).observe(tabsEl);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncArrows);
  tabsEl.querySelectorAll("img").forEach(function (im) {
    if (!im.complete) im.addEventListener("load", syncArrows, { once: true });
  });

  document.querySelectorAll("#tabs .tab").forEach(function (t) {
    t.addEventListener("click", function () {
      document.querySelectorAll("#tabs .tab").forEach(function (x) { x.classList.remove("on"); });
      t.classList.add("on");
      activeTab = t.getAttribute("data-cat");
      renderMenu();
      var r = t.getBoundingClientRect(), w = tabsEl.getBoundingClientRect();
      if (r.left < w.left || r.right > w.right) {
        tabsEl.scrollBy({ left: r.left - w.left - 20, behavior: "smooth" });
      }
    });
  });

  document.querySelectorAll("[data-open-cat]").forEach(function (a) {
    a.addEventListener("click", function () {
      var tab = document.querySelector('#tabs .tab[data-cat="' + a.getAttribute("data-open-cat") + '"]');
      if (tab) tab.click();
    });
  });

  /* ---------- toast ---------- */
  var toastTimer;
  function toast(msg) {
    var t = el("toast");
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("on"); }, 1800);
  }

  /* ---------- kitchen hours (IST) — evenings 6–11 PM, Tuesday closed.
     Outside hours: advance orders of ₹499+ (The Rangat Table or more) with 2 hrs notice. ---------- */
  function kitchenOpen() {
    var now = new Date();
    var ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
    var day = ist.getDay(), h = ist.getHours();
    return { open: day !== 2 && h >= 18 && h < 23, tuesday: day === 2, h: h };
  }
  window.RangatHours = { now: kitchenOpen, ADVANCE_MIN: 499 };
  function hours() {
    var k = kitchenOpen();
    var pill = el("status"), label = el("statusText");
    if (k.tuesday) { pill.classList.add("shut"); label.textContent = "Closed Tuesdays"; return; }
    if (k.open) { pill.classList.remove("shut"); label.textContent = "Open till 11 PM"; return; }
    pill.classList.add("shut");
    label.textContent = k.h < 18 ? "Opens 6 PM" : "Closed · Opens 6 PM";
  }

  /* ---------- mobile nav ---------- */
  el("burger").addEventListener("click", function () {
    el("nav").classList.toggle("menu-open");
  });
  document.querySelectorAll(".nav-links a").forEach(function (a) {
    a.addEventListener("click", function () { el("nav").classList.remove("menu-open"); });
  });

  /* ---------- init ---------- */
  renderMenu();
  hours();
  syncArrows();
  setTimeout(syncArrows, 400);
  setInterval(hours, 60000);
  el("year").textContent = new Date().getFullYear();
})();
