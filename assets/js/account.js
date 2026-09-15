/* Rangat Biryani — auth modal + account panel */
(function () {
  "use strict";
  var S = window.RangatStore;

  function el(id) { return document.getElementById(id); }
  function money(n) { return "₹" + Number(n).toLocaleString("en-IN"); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  var authMode = "login";
  var acctTab = "profile";
  var afterAuth = null;

  /* ---------------- auth modal ---------------- */
  function openAuth(mode, cb) {
    authMode = mode || "login";
    afterAuth = cb || null;
    renderAuth();
    el("authOvl").classList.add("open");
  }
  function closeAuth() {
    el("authOvl").classList.remove("open");
    afterAuth = null;
  }

  function renderAuth(err) {
    var isLogin = authMode === "login";
    el("authOvl").innerHTML =
      '<div class="scrim" data-xauth></div>' +
      '<div class="card-m auth-card" role="dialog" aria-label="Sign in">' +
        '<button class="x" data-xauth aria-label="Close">✕</button>' +
        '<img class="auth-crest" src="assets/img/logo.png" alt="" />' +
        "<h3>" + (isLogin ? "Welcome back" : "Join the darbar") + "</h3>" +
        '<p class="auth-sub">' + (isLogin
          ? "Sign in to reuse your addresses and track past orders."
          : "New here? Your first order gets 25% off.") + "</p>" +
        (err ? '<div class="form-err">' + esc(err) + "</div>" : "") +
        '<div class="fields">' +
          (isLogin ? "" :
            '<label class="fl"><span>Full name</span><input id="auName" type="text" autocomplete="name" placeholder="Your name" /></label>') +
          '<label class="fl"><span>Mobile number</span><input id="auPhone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="10-digit number" /></label>' +
          (isLogin ? "" :
            '<label class="fl"><span>Email <em>(optional)</em></span><input id="auEmail" type="email" autocomplete="email" placeholder="you@example.com" /></label>') +
          '<label class="fl"><span>Password</span><input id="auPass" type="password" autocomplete="' + (isLogin ? "current-password" : "new-password") + '" placeholder="At least 4 characters" /></label>' +
        "</div>" +
        '<button class="btn btn-red btn-lg auth-go" id="auGo">' + (isLogin ? "Sign in" : "Create account") + "</button>" +
        '<p class="auth-swap">' + (isLogin ? "No account yet? " : "Already have an account? ") +
          '<button id="auSwap">' + (isLogin ? "Create one" : "Sign in") + "</button></p>" +
        '<p class="auth-fine">Saved on this device only. We never share your number.</p>' +
      "</div>";

    el("auGo").addEventListener("click", submitAuth);
    el("auSwap").addEventListener("click", function () {
      authMode = isLogin ? "signup" : "login";
      renderAuth();
    });
    el("authOvl").querySelectorAll("[data-xauth]").forEach(function (b) {
      b.addEventListener("click", closeAuth);
    });
    el("authOvl").querySelectorAll("input").forEach(function (i) {
      i.addEventListener("keydown", function (e) { if (e.key === "Enter") submitAuth(); });
    });
    setTimeout(function () {
      var f = el(isLogin ? "auPhone" : "auName");
      if (f) f.focus();
    }, 60);
  }

  function submitAuth() {
    var res;
    if (authMode === "login") {
      res = S.login(el("auPhone").value, el("auPass").value);
    } else {
      res = S.signup(el("auName").value, el("auPhone").value, el("auPass").value, el("auEmail").value);
    }
    if (res.error) { renderAuth(res.error); return; }
    var cb = afterAuth;
    closeAuth();
    syncNav();
    toast("Signed in as " + res.account.name.split(" ")[0]);
    if (cb) cb(res.account);
  }

  /* ---------------- account panel ---------------- */
  function openAccount(tab) {
    if (!S.isLoggedIn()) { openAuth("login", function () { openAccount(tab); }); return; }
    acctTab = tab || "profile";
    renderAccount();
    el("acctPanel").classList.add("open");
  }
  function closeAccount() { el("acctPanel").classList.remove("open"); }

  function renderAccount() {
    var acc = S.current();
    if (!acc) { closeAccount(); return; }
    var tabs = [["profile", "Profile"], ["addresses", "Addresses"], ["orders", "Orders"]];
    var body =
      acctTab === "profile" ? profileTab(acc) :
      acctTab === "addresses" ? addressTab(acc) : orderTab(acc);

    el("acctPanel").innerHTML =
      '<div class="scrim" data-xacct></div>' +
      '<aside class="panel acct" role="dialog" aria-label="My account">' +
        '<div class="acct-top">' +
          '<button class="x" data-xacct aria-label="Close">✕</button>' +
          '<div class="acct-id">' +
            '<span class="acct-av">' + esc(acc.name.trim().charAt(0)) + "</span>" +
            "<div><h3>" + esc(acc.name) + "</h3>" +
            '<span class="acct-ph">+91 ' + esc(acc.phone) + "</span></div>" +
          "</div>" +
          '<div class="acct-quick">' +
            '<div><b>' + acc.orders.length + "</b><span>Orders</span></div>" +
            '<div><b>' + acc.addresses.length + "</b><span>Addresses</span></div>" +
            '<div><b>' + (acc.firstOfferUsed || acc.orders.length ? "10%" : "25%") + "</b><span>Next discount</span></div>" +
          "</div>" +
          '<div class="acct-tabs">' + tabs.map(function (t) {
            return '<button class="atab' + (acctTab === t[0] ? " on" : "") + '" data-atab="' + t[0] + '">' + t[1] + "</button>";
          }).join("") + "</div>" +
        "</div>" +
        '<div class="acct-body">' + body + "</div>" +
        '<div class="acct-foot"><button class="btn btn-line" id="acLogout">Sign out</button></div>' +
      "</aside>";

    el("acctPanel").querySelectorAll("[data-xacct]").forEach(function (b) {
      b.addEventListener("click", closeAccount);
    });
    el("acctPanel").querySelectorAll("[data-atab]").forEach(function (b) {
      b.addEventListener("click", function () { acctTab = b.getAttribute("data-atab"); renderAccount(); });
    });
    el("acLogout").addEventListener("click", function () {
      S.logout(); closeAccount(); syncNav(); toast("Signed out");
    });
    wireTab(acc);
  }

  function profileTab(acc) {
    var joined = new Date(acc.joined).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
    return '<div class="fields">' +
        '<label class="fl"><span>Full name</span><input id="pfName" type="text" value="' + esc(acc.name) + '" /></label>' +
        '<label class="fl"><span>Mobile number</span><input type="tel" value="+91 ' + esc(acc.phone) + '" disabled /></label>' +
        '<label class="fl"><span>Email</span><input id="pfEmail" type="email" value="' + esc(acc.email) + '" placeholder="you@example.com" /></label>' +
        '<button class="btn btn-gold" id="pfSave">Save changes</button>' +
      "</div>" +
      '<div class="acct-sep">Password</div>' +
      '<div class="fields">' +
        '<label class="fl"><span>Current password</span><input id="pfOld" type="password" placeholder="••••" /></label>' +
        '<label class="fl"><span>New password</span><input id="pfNew" type="password" placeholder="At least 4 characters" /></label>' +
        '<button class="btn btn-line" id="pfPw">Update password</button>' +
      "</div>" +
      '<p class="acct-fine">Customer since ' + joined + ". Details are stored on this device only.</p>";
  }

  function addressTab(acc) {
    var list = acc.addresses.length
      ? acc.addresses.map(function (a) {
          return '<div class="addr' + (a.primary ? " primary" : "") + '">' +
            '<div class="addr-head"><span class="addr-tag">' + esc(a.label || "Address") + "</span>" +
              (a.primary ? '<span class="addr-def">Default</span>' : "") + "</div>" +
            "<p>" + esc(a.line) + "<br />" + esc(a.area) + (a.pin ? " — " + esc(a.pin) : "") + "</p>" +
            (a.km != null ? '<span class="addr-km">' + a.km.toFixed(1) + " km from kitchen · " +
              (a.km <= S.FREE_RADIUS_KM ? "free delivery" : "delivery charged") + "</span>" : "") +
            '<div class="addr-acts">' +
              (a.primary ? "" : '<button data-def="' + a.id + '">Make default</button>') +
              '<button data-del="' + a.id + '" class="danger">Remove</button>' +
            "</div></div>";
        }).join("")
      : '<p class="acct-empty">No saved addresses yet. Add one below and it will be ready at checkout.</p>';

    return list +
      '<div class="acct-sep">Add an address</div>' +
      '<div class="fields">' +
        '<label class="fl"><span>Label</span><input id="adLabel" type="text" placeholder="Home, Office…" /></label>' +
        '<label class="fl"><span>Flat / house / street</span><input id="adLine" type="text" placeholder="B-42, second floor, Gali No. 3" /></label>' +
        '<label class="fl"><span>Area</span><select id="adArea">' +
          S.AREAS.map(function (a) { return '<option value="' + a.km + '">' + esc(a.name) + "</option>"; }).join("") +
        "</select></label>" +
        '<label class="fl"><span>Pincode <em>(optional)</em></span><input id="adPin" type="text" inputmode="numeric" placeholder="110059" /></label>' +
        '<button class="btn btn-gold" id="adSave">Save address</button>' +
      "</div>";
  }

  function orderTab(acc) {
    if (!acc.orders.length) {
      return '<p class="acct-empty">No orders yet. Once you place one it will show up here with its full breakdown.</p>';
    }
    var pending = acc.orders.filter(function (o) { return o.status !== "sent"; }).length;
    var banner = pending
      ? '<div class="pend-note"><b>' + pending + " order" + (pending > 1 ? "s" : "") +
        " not sent yet</b><span>These were built here but never sent to the kitchen, so nothing is cooking. Finish one, edit its items, or remove it.</span></div>"
      : "";

    return banner + acc.orders.map(function (o, idx) {
      var d = new Date(o.placed);
      var isPending = o.status !== "sent";
      return '<div class="ord' + (isPending ? " pending" : idx === 0 ? " latest" : "") + '">' +
        '<div class="ord-head">' +
          "<div><span class=\"ord-no\">" + esc(o.id) + "</span>" +
          '<span class="ord-when">' + d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) + "</span></div>" +
          '<span class="ord-state' + (isPending ? " wait" : " live") + '">' + (isPending ? "Not sent" : "Sent") + "</span>" +
        "</div>" +
        '<ul class="ord-items">' + o.items.map(function (i) {
          return "<li><span>" + i.qty + "× " + esc(i.name) + "</span><span>" + money(i.qty * i.price) + "</span></li>";
        }).join("") + "</ul>" +
        '<div class="ord-sums">' +
          '<div><span>Subtotal</span><span>' + money(o.subtotal) + "</span></div>" +
          (o.discount ? '<div class="cut"><span>' + esc(o.offer.label) + "</span><span>−" + money(o.discount) + "</span></div>" : "") +
          "<div><span>Delivery" + (o.delivery.partner ? " · " + esc(o.delivery.partner) : "") + "</span><span>" +
            (o.delivery.fee ? money(o.delivery.fee) : '<em class="free">FREE</em>') + "</span></div>" +
          '<div class="tot"><span>' + (isPending ? "Payable" : "Paid") + "</span><span>" + money(o.total) + "</span></div>" +
        "</div>" +
        '<div class="ord-to">' + esc(o.address.line) + ", " + esc(o.address.area) + "</div>" +
        (isPending
          ? '<div class="ord-acts">' +
              '<button class="btn btn-red ord-go" data-finish="' + esc(o.id) + '">Complete order →</button>' +
              '<div class="ord-sub">' +
                '<button class="ord-edit" data-edit="' + esc(o.id) + '">Edit items</button>' +
                '<button class="ord-drop" data-drop="' + esc(o.id) + '">Remove</button>' +
              "</div>" +
            "</div>"
          : "") +
      "</div>";
    }).join("");
  }

  function wireTab(acc) {
    if (acctTab === "profile") {
      el("pfSave").addEventListener("click", function () {
        S.update({ name: el("pfName").value.trim() || acc.name, email: el("pfEmail").value.trim() });
        syncNav(); renderAccount(); toast("Profile updated");
      });
      el("pfPw").addEventListener("click", function () {
        var r = S.changePassword(el("pfOld").value, el("pfNew").value);
        toast(r.error || "Password updated");
        if (!r.error) renderAccount();
      });
    }
    if (acctTab === "addresses") {
      el("adSave").addEventListener("click", function () {
        var line = el("adLine").value.trim();
        if (!line) { toast("Add the flat and street first"); return; }
        var sel = el("adArea");
        S.addAddress({
          label: el("adLabel").value.trim() || "Home",
          line: line,
          area: sel.options[sel.selectedIndex].text,
          km: parseFloat(sel.value),
          pin: el("adPin").value.trim()
        });
        renderAccount(); toast("Address saved");
      });
      el("acctPanel").querySelectorAll("[data-def]").forEach(function (b) {
        b.addEventListener("click", function () {
          S.updateAddress(b.getAttribute("data-def"), { primary: true }); renderAccount();
        });
      });
      el("acctPanel").querySelectorAll("[data-del]").forEach(function (b) {
        b.addEventListener("click", function () {
          S.removeAddress(b.getAttribute("data-del")); renderAccount(); toast("Address removed");
        });
      });
    }
    if (acctTab === "orders") {
      el("acctPanel").querySelectorAll("[data-finish]").forEach(function (b) {
        b.addEventListener("click", function () {
          closeAccount();
          window.RangatCheckout.resume(b.getAttribute("data-finish"));
        });
      });
      el("acctPanel").querySelectorAll("[data-edit]").forEach(function (b) {
        b.addEventListener("click", function () {
          var o = editOrder(b.getAttribute("data-edit"));
          if (!o) { renderAccount(); return; }
          closeAccount();
          document.getElementById("drawer").classList.add("open");
          toast("Order " + o.id + " moved back to your cart");
        });
      });
      el("acctPanel").querySelectorAll("[data-drop]").forEach(function (b) {
        b.addEventListener("click", function () {
          var id = b.getAttribute("data-drop");
          if (b.getAttribute("data-armed") !== "1") {
            b.setAttribute("data-armed", "1");
            b.textContent = "Tap again";
            b.classList.add("armed");
            setTimeout(function () {
              if (!b.isConnected) return;
              b.removeAttribute("data-armed");
              b.textContent = "Remove";
              b.classList.remove("armed");
            }, 3200);
            return;
          }
          S.removeOrder(id);
          renderAccount();
          toast("Draft order removed");
        });
      });
    }
  }

  /* Restore an unsent order's items into the cart so it can be edited, then
     discard the draft — otherwise the customer ends up with two copies.
     Orders saved before item ids were stored fall back to a name lookup. */
  function editOrder(orderId) {
    var o = S.getOrder(orderId);
    if (!o || o.status === "sent") { toast("That order can no longer be edited"); return null; }
    var byName = {};
    window.RANGAT_MENU.sections.forEach(function (s) {
      s.items.forEach(function (m) { byName[m.name] = m.id; });
    });
    var missing = 0;
    window.Rangat.clearCart();
    o.items.forEach(function (i) {
      var id = i.id || byName[i.name];
      if (!id) { missing++; return; }
      for (var n = 0; n < i.qty; n++) window.Rangat.addById(id);
    });
    if (missing) toast(missing + " item" + (missing > 1 ? "s" : "") + " no longer on the menu");
    S.removeOrder(orderId);
    return o;
  }

  /* ---------------- nav ---------------- */
  function syncNav() {
    var acc = S.current();
    var btn = el("acctBtn");
    if (!btn) return;
    btn.innerHTML = acc
      ? '<span class="nav-av">' + esc(acc.name.trim().charAt(0)) + "</span><span>" + esc(acc.name.split(" ")[0]) + "</span>"
      : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg><span>Sign in</span>';
    btn.setAttribute("aria-label", acc ? "My account" : "Sign in");
  }

  function toast(msg) {
    var t = el("toast");
    t.textContent = msg;
    t.classList.add("on");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove("on"); }, 2000);
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { closeAuth(); closeAccount(); }
  });
  el("acctBtn").addEventListener("click", function () {
    if (S.isLoggedIn()) openAccount("profile"); else openAuth("login");
  });
  var fa = el("footAcct");
  if (fa) fa.addEventListener("click", function (e) { e.preventDefault(); openAccount("profile"); });

  syncNav();

  window.RangatAccount = {
    openAuth: openAuth,
    openAccount: openAccount,
    syncNav: syncNav,
    toast: toast,
    esc: esc,
    money: money
  };
})();
