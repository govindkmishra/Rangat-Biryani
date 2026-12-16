/* Rangat Biryani — checkout: address + location, offers, delivery pricing, review */
(function () {
  "use strict";
  var S = window.RangatStore;
  var A = window.RangatAccount;
  var PHONE = "919870543242";

  function el(id) { return document.getElementById(id); }
  var money = A.money, esc = A.esc, toast = A.toast;

  var step = 1;                 // 1 address · 2 review · 3 offer · 4 done
  var chosenAddr = null;
  var delivery = null;
  var offer = null;
  var offerOn = true;
  var payMode = "cod";
  var locating = false;
  var placed = null;
  var custName = "", custPhone = "";

  function cartItems() {
    var c = window.Rangat.cart;
    return Object.keys(c).map(function (k) { return c[k]; });
  }
  function subtotal() { return window.Rangat.subtotal(); }

  function discount() {
    if (!offer || !offerOn || !offer.eligible) return 0;
    return offer.kind === "flat" ? offer.amount : S.offerValue({ kind: "pct", value: offer.pct, cap: offer.cap, noCombos: offer.noCombos }, subtotal());
  }
  function deliveryFee() {
    return delivery && delivery.inRange && delivery.fee ? delivery.fee : 0;
  }
  function grand() { return Math.max(0, subtotal() - discount()) + deliveryFee(); }

  /* ---------------- open / close ---------------- */
  function open() {
    if (!cartItems().length) return;
    var me = S.current();
    custName = me.name || "";
    custPhone = me.phone || "";
    step = 1;
    offerOn = true;
    offer = S.eligibleOffer(subtotal());
    chosenAddr = S.primaryAddress();
    delivery = chosenAddr && chosenAddr.km != null ? S.deliveryFor(chosenAddr.km) : null;
    render();
    el("ckOvl").classList.add("open");
  }
  function close() { el("ckOvl").classList.remove("open"); }

  /* ---------------- render ---------------- */
  function render() {
    var labels = ["Address", "Review", "Offer", "Done"];
    var rail = labels.map(function (l, i) {
      var n = i + 1;
      return '<span class="ck-step' + (step === n ? " on" : step > n ? " done" : "") + '">' +
        '<b>' + (step > n ? "✓" : n) + "</b>" + l + "</span>";
    }).join("");

    var body =
      step === 1 ? stepAddress() :
      step === 2 ? stepReview() :
      step === 3 ? stepOffer() : stepDone();

    el("ckOvl").innerHTML =
      '<div class="scrim" data-xck></div>' +
      '<div class="card-m ck-card" role="dialog" aria-label="Checkout">' +
        '<button class="x" data-xck aria-label="Close">✕</button>' +
        '<div class="ck-rail">' + rail + "</div>" +
        '<div class="ck-body">' + body + "</div>" +
        (step < 4 ? '<div class="ck-bar">' + bar() + "</div>" : "") +      "</div>";

    el("ckOvl").querySelectorAll("[data-xck]").forEach(function (b) {
      b.addEventListener("click", close);
    });
    wire();
  }

  function bar() {
    var d = discount(), f = deliveryFee();
    return '<div class="ck-sums">' +
        '<div><span>Subtotal</span><span>' + money(subtotal()) + "</span></div>" +
        (d ? '<div class="cut"><span>' + esc(offer.label) + "</span><span>−" + money(d) + "</span></div>" : "") +
        "<div><span>Delivery" + (delivery && delivery.partner ? " · " + esc(delivery.partner) : "") + "</span><span>" +
          (delivery == null ? '<em class="pend">Set address</em>'
            : !delivery.inRange ? '<em class="pend">Out of range</em>'
            : f ? money(f) : '<em class="free">FREE</em>') + "</span></div>" +
        '<div class="tot"><span>Total payable</span><span>' + money(grand()) + "</span></div>" +
      "</div>" +
      '<div class="ck-nav">' +
        (step > 1 ? '<button class="btn btn-line" id="ckBack">Back</button>' : "") +
        '<button class="btn btn-red btn-lg" id="ckNext">' +
          (step === 3 ? "Place order · " + money(grand()) : "Continue") + "</button>" +
      "</div>";
  }

  /* ---- step 1: address + location ---- */
  var addonsOpen = false;
  function addonStrip() {
    var sec = null;
    window.RANGAT_MENU.sections.forEach(function (s) { if (s.id === "addons") sec = s; });
    if (!sec) return "";
    var c = window.Rangat.cart;
    var added = sec.items.filter(function (i) { return c[i.id] && c[i.id].qty; });
    var list = addonsOpen ? sec.items : added;
    var hidden = sec.items.length - list.length;
    return '<div class="addons">' +
        '<div class="addons-h"><b>Add-Ons</b><span>' +
          (added.length ? added.length + (added.length === 1 ? ' added' : ' added') : 'None added yet') + '</span></div>' +
        (list.length ? '<ul class="addon-list">' + list.map(function (i) {
          var q = c[i.id] ? c[i.id].qty : 0;
          return '<li class="addon-li' + (q ? " has" : "") + '" data-addon="' + i.id + '">' +
            (i.img ? '<img src="' + i.img + '" alt="" loading="lazy" decoding="async" />' : '<span class="addon-ph"></span>') +
            '<span class="addon-txt"><span class="addon-n">' + esc(i.name) + "</span>" +
              (i.note ? '<span class="addon-note">' + esc(i.note) + "</span>" : "") + "</span>" +
            '<span class="addon-p">' + money(i.price) + "</span>" +
            (q
              ? '<span class="addon-step">' +
                  '<button data-adec="' + i.id + '" aria-label="Remove one ' + esc(i.name) + '">−</button>' +
                  '<span class="addon-q">' + q + "</span>" +
                  '<button data-aadd="' + i.id + '" aria-label="Add another ' + esc(i.name) + '">+</button>' +
                "</span>"
              : '<button class="addon-add" data-aadd="' + i.id + '" aria-label="Add ' + esc(i.name) + '">Add</button>') +
          "</li>";
        }).join("") + "</ul>" : "") +
        (hidden
          ? '<button class="addon-more" id="ckAddonsMore">+ Show ' + (added.length ? 'more add-ons' : 'add-ons') + ' (' + hidden + ')</button>'
          : (addonsOpen && sec.items.length > added.length
              ? '<button class="addon-more" id="ckAddonsMore">Show less</button>' : "")) +
      "</div>";
  }

  function stepAddress() {
    var acc = S.current();
    var saved = acc.addresses.map(function (a) {
      var dv = a.km != null ? S.deliveryFor(a.km) : null;
      return '<label class="pick' + (chosenAddr && chosenAddr.id === a.id ? " on" : "") + '">' +
        '<input type="radio" name="ckaddr" value="' + a.id + '"' +
          (chosenAddr && chosenAddr.id === a.id ? " checked" : "") + " />" +
        '<span class="pick-b">' +
          '<span class="pick-t">' + esc(a.label || "Address") +
            (a.primary ? ' <em class="addr-def">Default</em>' : "") + "</span>" +
          "<span class=\"pick-d\">" + esc(a.line) + ", " + esc(a.area) + "</span>" +
          (dv ? '<span class="pick-k">' + a.km.toFixed(1) + " km · " +
            (dv.free ? "free delivery" : dv.inRange ? money(dv.fee) + " via " + dv.partner : "out of range") +
            "</span>" : "") +
        "</span></label>";
    }).join("");

    return '<h3>Who\'s it for?</h3>' +
      '<p class="ck-sub">No sign-up needed. We only need this so the rider can reach you — it\'s remembered on this device for next time.</p>' +
      '<div class="fields">' +
        '<label class="fl"><span>Your name</span><input id="ckName" type="text" autocomplete="name" placeholder="Your name" value="' + esc(custName) + '" /></label>' +
        '<label class="fl"><span>Mobile number</span><input id="ckPhone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="10-digit number" value="' + esc(custPhone) + '" /></label>' +
      "</div>" +
      '<h3 style="margin-top:22px">Where should it go?</h3>' +
      '<p class="ck-sub">We measure from the kitchen in Mansaram Park. Inside ' + S.FREE_RADIUS_KM +
        ' km delivery is on us; past that you pay the partner\'s actual fare.</p>' +
      (saved ? '<div class="picks">' + saved + "</div>" : "") +
      '<button class="geo" id="ckGeo"' + (locating ? " disabled" : "") + ">" +
        '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>' +
        (locating ? "Finding you…" : "Detect my location") + "</button>" +
      '<div class="acct-sep">Or add a new address</div>' +
      '<div class="fields">' +
        '<label class="fl"><span>Label</span><input id="ckLabel" type="text" placeholder="Home, Office…" /></label>' +
        '<label class="fl"><span>Flat / house / street</span><input id="ckLine" type="text" placeholder="B-42, second floor, Gali No. 3" /></label>' +
        '<label class="fl"><span>Area</span><select id="ckArea">' +
          S.AREAS.map(function (a) { return '<option value="' + a.km + '">' + esc(a.name) + "</option>"; }).join("") +
        "</select></label>" +
        '<button class="btn btn-gold" id="ckAddAddr">Use this address</button>' +
      "</div>" +
      (delivery && !delivery.inRange
        ? '<div class="ck-warn">' + esc(delivery.note) + "</div>" : "");
  }

  /* ---- step 3: offers ---- */
  function stepOffer() {
    var sub = subtotal();
    var d = offer.kind === "flat" ? offer.amount : S.offerValue({ kind: "pct", value: offer.pct, cap: offer.cap, noCombos: offer.noCombos }, sub);
    var first = offer.code === "FIRST25";
    var others = S.otherOffers(sub, offer.code);

    return "<h3>Your offer</h3>" +
      '<p class="ck-sub">Applied automatically — we pick whichever saves you the most.</p>' +
      '<div class="offer-card' + (first ? " big" : "") + (offer.eligible ? "" : " locked") + '">' +
        '<div class="oc-pct">' + (offer.kind === "flat" ? "₹250" : offer.pct + "%") + "</div>" +
        "<div class=\"oc-i\"><h4>" + esc(offer.label) + "</h4>" +
          "<p>" + esc(offer.note) + "</p>" +
          (offer.blocker ? '<p class="oc-block">' + esc(offer.blocker) + "</p>"
            : '<p class="oc-save">Saves you ' + money(d) + " on this order.</p>") +
        "</div>" +
        (offer.eligible
          ? '<label class="oc-tog"><input type="checkbox" id="ckOfferOn"' + (offerOn ? " checked" : "") + ' /><span></span></label>'
          : "") +
      "</div>" +
      (others.length
        ? '<div class="oc-more">' + others.map(function (o) {
            return '<div class="oc-row' + (o.reachable ? " ok" : "") + '">' +
              "<span>" + esc(o.label) + "</span>" +
              "<span>" + (o.reachable ? "worth " + money(o.amount)
                : "₹" + o.short + " away") + "</span></div>";
          }).join("") + "</div>"
        : "") +
      savingsBox(sub, Math.max(0, sub - d) + deliveryFee()) +
      (first
        ? '<p class="acct-fine">The 25% is single-use and has no upper limit. It does not apply to combos, which are already at a reduced price. After that you simply pay our reduced direct prices.</p>'
        : "");
  }

  /* Honest framing: these are the kitchen's own estimates of what the same
     food costs through an aggregator, not published numbers. */
  function savingsBox(sub, payable) {
    var appPrice = S.appEquivalent(sub);
    var saved = S.savingsVsApps(sub, payable);
    if (saved < 20) return "";
    return '<div class="savebox">' +
        '<div class="sb-l"><span class="sb-tag">Ordering direct</span>' +
          "<b>You save about " + money(saved) + "</b>" +
          "<span class=\"sb-n\">Same food on a delivery app works out near " + money(appPrice) +
            " once their menu markup and platform fees are added.</span></div>" +
        '<div class="sb-r"><span class="sb-x">' + money(appPrice) + "</span>" +
          "<span class=\"sb-y\">" + money(payable) + "</span></div>" +
      "</div>";
  }

  /* ---- step 2: review ---- */
  function stepReview() {
    var items = cartItems().map(function (i) {
      return '<li class="ck-li" data-line="' + i.id + '">' +
          (i.img
            ? '<img src="' + i.img + '" alt="" loading="lazy" decoding="async" />'
            : '<span class="ck-li-ph"></span>') +
          '<span class="ck-li-t"><span class="ck-li-n">' + esc(i.name) + "</span>" +
            '<span class="ck-li-u">' + money(i.price) + " each</span></span>" +
          '<span class="ck-li-p">' + money(i.qty * i.price) + "</span>" +
          '<span class="addon-step">' +
            '<button data-ldec="' + i.id + '" aria-label="Remove one ' + esc(i.name) + '">−</button>' +
            '<span class="addon-q">' + i.qty + "</span>" +
            '<button data-linc="' + i.id + '" aria-label="Add another ' + esc(i.name) + '">+</button>' +
          "</span>" +
        "</li>";
    }).join("");

    return "<h3>Check it over</h3>" +
      '<p class="ck-sub">Change any quantity here, or head back to the menu to add something else.</p>' +
      '<ul class="ck-list">' + items + "</ul>" +
      '<button class="ck-back-menu" id="ckToMenu">← Back to the full menu</button>' +
      addonStrip() +
      '<div class="ck-to">' +
        '<div class="ck-to-l">Delivering to</div>' +
        "<div>" + esc(chosenAddr.line) + "<br />" + esc(chosenAddr.area) + "</div>" +
        (delivery ? '<div class="ck-to-k">' + delivery.km.toFixed(1) + " km · " +
          (delivery.free ? "free delivery by our own rider"
            : "sent with " + esc(delivery.partner) + " — " + money(delivery.fee) + " charged at cost") + "</div>" : "") +
      "</div>" +
      '<div class="acct-sep">Payment</div>' +
      '<div class="pays">' +
        payOpt("cod", "Cash on delivery", "Pay the rider when the food arrives.") +
        payOpt("upi", "UPI on delivery", "Scan and pay at the door.") +
      "</div>" +
      savingsBox(subtotal(), grand()) +
      hoursNote() +
      '<p class="acct-fine">We confirm every order on WhatsApp before the degchi goes on. Fresh dum takes about an hour.</p>';
  }
  /* Kitchen runs 6–11 PM. Outside that, only advance orders of ₹649+ with 2 hrs notice. */
  function hoursNote() {
    var H = window.RangatHours;
    if (!H) return "";
    var k = H.now();
    if (k.open) return "";
    var big = subtotal() >= H.ADVANCE_MIN;
    var msg = k.tuesday
      ? "We're closed on Tuesdays. Send your order and we'll confirm it for Wednesday evening (6–11 PM)."
      : big
        ? "The kitchen is closed right now (open 6–11 PM). Orders of ₹649+ can be cooked outside these hours with 2 hours' notice — mention your preferred time on WhatsApp."
        : "The kitchen is open 6–11 PM. Your order will be cooked once we open" + (k.h >= 23 ? " tomorrow evening" : " at 6 PM") +
          ". Orders of ₹649+ can be prepared earlier with 2 hours' notice.";
    return '<div class="ck-warn">' + msg + "</div>";
  }
  function payOpt(id, title, sub) {
    return '<label class="pick' + (payMode === id ? " on" : "") + '">' +
      '<input type="radio" name="ckpay" value="' + id + '"' + (payMode === id ? " checked" : "") + " />" +
      '<span class="pick-b"><span class="pick-t">' + title + "</span>" +
      '<span class="pick-d">' + sub + "</span></span></label>";
  }

  /* ---- step 4: confirmation ---- */
  function stepDone() {
    var o = placed;
    return '<div class="ck-done">' +
        '<div class="tick">✓</div>' +
        "<h3>Order " + esc(o.id) + (o.status === "sent" ? " is confirmed" : " is ready") + "</h3>" +
        '<p class="ck-sub">' + (o.status === "sent"
          ? "Already sent to the kitchen. We'll confirm on WhatsApp shortly."
          : "One last step — send it to the kitchen on WhatsApp. Nothing reaches us until you do.") + "</p>" +
        '<div class="ck-sums standalone">' +
          '<div><span>Subtotal</span><span>' + money(o.subtotal) + "</span></div>" +
          (o.discount ? '<div class="cut"><span>' + esc(o.offer.label) + "</span><span>−" + money(o.discount) + "</span></div>" : "") +
          "<div><span>Delivery" + (o.delivery.partner ? " · " + esc(o.delivery.partner) : "") + "</span><span>" +
            (o.delivery.fee ? money(o.delivery.fee) : '<em class="free">FREE</em>') + "</span></div>" +
          '<div class="tot"><span>Payable ' + (o.pay === "cod" ? "in cash" : "by UPI") + "</span><span>" + money(o.total) + "</span></div>" +
        "</div>" +
        '<a class="btn btn-red btn-lg" id="ckWa" href="' + waLink(o) + '" target="_blank" rel="noopener">' +
          (o.status === "sent" ? "Reopen WhatsApp" : "Send on WhatsApp") + "</a>" +
        '<div class="qr-block">' +
          '<div class="qr-or"><span>or scan to chat</span></div>' +
          '<img class="qr-img" src="assets/img/wa-qr.jpg" alt="WhatsApp QR code for Rangat Biryani" decoding="async" width="720" height="720" />' +
          '<p class="qr-cap">On a laptop? Open WhatsApp on your phone and scan this to message the kitchen. Quote order <b>' + esc(o.id) + "</b>.</p>" +
        "</div>" +
        '<button class="btn btn-line" id="ckOrders">View my orders</button>' +
      "</div>";
  }

  function waLink(o) {
    var lines = o.items.map(function (i) { return i.qty + "× " + i.name + " — " + money(i.qty * i.price); }).join("\n");
    var txt = "Rangat Biryani — order " + o.id + "\n\n" + lines +
      "\n\nSubtotal: " + money(o.subtotal) +
      (o.discount ? "\n" + o.offer.label + ": −" + money(o.discount) : "") +
      "\nDelivery" + (o.delivery.partner ? " (" + o.delivery.partner + ")" : "") + ": " +
        (o.delivery.fee ? money(o.delivery.fee) : "Free") +
      "\nTotal: " + money(o.total) +
      "\n\nName: " + o.name +
      "\nPhone: +91 " + o.phone +
      "\nAddress: " + o.address.line + ", " + o.address.area +
      "\nPayment: " + (o.pay === "cod" ? "Cash on delivery" : "UPI on delivery") +
      "\n\nPlease confirm. 🍛";
    return "https://wa.me/" + PHONE + "?text=" + encodeURIComponent(txt);
  }

  /* ---------------- wiring ---------------- */
  function wire() {
    var next = el("ckNext"), back = el("ckBack");
    if (back) back.addEventListener("click", function () { step--; render(); });
    if (next) next.addEventListener("click", advance);

    if (step === 1) {
      el("ckName").addEventListener("input", function () { custName = this.value; });
      el("ckPhone").addEventListener("input", function () { custPhone = this.value; });
      el("ckOvl").querySelectorAll('input[name="ckaddr"]').forEach(function (r) {
        r.addEventListener("change", function () {
          var acc = S.current();
          chosenAddr = acc.addresses.filter(function (a) { return a.id === r.value; })[0];
          delivery = chosenAddr.km != null ? S.deliveryFor(chosenAddr.km) : null;
          render();
        });
      });
      el("ckAddAddr").addEventListener("click", function () {
        var line = el("ckLine").value.trim();
        if (!line) { toast("Add the flat and street first"); return; }
        var sel = el("ckArea");
        S.addAddress({
          label: el("ckLabel").value.trim() || "Home",
          line: line,
          area: sel.options[sel.selectedIndex].text,
          km: parseFloat(sel.value)
        });
        var acc = S.current();
        chosenAddr = acc.addresses[acc.addresses.length - 1];
        delivery = S.deliveryFor(chosenAddr.km);
        render();
        toast("Address saved");
      });
      el("ckGeo").addEventListener("click", detect);
    }

    if (step === 3) {
      var t = el("ckOfferOn");
      if (t) t.addEventListener("change", function () { offerOn = t.checked; render(); });
    }

    if (step === 2) {
      /* line steppers — emptying the cart drops back to the menu */
      el("ckOvl").querySelectorAll("[data-linc]").forEach(function (b) {
        b.addEventListener("click", function () {
          window.Rangat.addById(b.getAttribute("data-linc"));
          afterCartEdit();
        });
      });
      el("ckOvl").querySelectorAll("[data-ldec]").forEach(function (b) {
        b.addEventListener("click", function () {
          window.Rangat.removeById(b.getAttribute("data-ldec"));
          afterCartEdit();
        });
      });
      el("ckOvl").querySelectorAll("[data-aadd]").forEach(function (b) {
        b.addEventListener("click", function () {
          window.Rangat.addById(b.getAttribute("data-aadd"));
          afterCartEdit();
        });
      });
      el("ckOvl").querySelectorAll("[data-adec]").forEach(function (b) {
        b.addEventListener("click", function () {
          window.Rangat.removeById(b.getAttribute("data-adec"));
          afterCartEdit();
        });
      });
      var moreBtn = el("ckAddonsMore");
      if (moreBtn) moreBtn.addEventListener("click", function () { addonsOpen = !addonsOpen; render(); });
      el("ckToMenu").addEventListener("click", function () {
        close();
        var m = document.getElementById("menu");
        if (m) window.scrollTo({ top: m.offsetTop - 20, behavior: "smooth" });
        toast("Add what you like — your order is saved");
      });
      el("ckOvl").querySelectorAll('input[name="ckpay"]').forEach(function (r) {
        r.addEventListener("change", function () { payMode = r.value; render(); });
      });
    }

    if (step === 4) {
      var wa = el("ckWa");
      if (wa) wa.addEventListener("click", function () {
        if (placed && placed.status !== "sent") {
          S.markOrderSent(placed.id);
          placed.status = "sent";
          setTimeout(function () { if (step === 4) render(); }, 400);
        }
      });
      el("ckOrders").addEventListener("click", function () {
        close(); A.openAccount("orders");
      });
    }
  }

  /* Cart edits can change which offer applies, and can empty the cart entirely. */
  function afterCartEdit() {
    if (!cartItems().length) {
      close();
      toast("Cart is empty — add something to order");
      return;
    }
    offer = S.eligibleOffer(subtotal());
    render();
  }

  function advance() {
    if (step === 1) {
      if (custName.trim().length < 2) { toast("Add your name so we know who it's for"); el("ckName").focus(); return; }
      if (!S.validPhone(custPhone)) { toast("Enter a 10-digit mobile number for the rider"); el("ckPhone").focus(); return; }
      S.saveDetails(custName, custPhone);
      if (!chosenAddr) { toast("Pick or add a delivery address"); return; }
      if (delivery && !delivery.inRange) { toast("That address is outside our range — call the kitchen"); return; }
      offer = S.eligibleOffer(subtotal());
      step = 2; render(); return;
    }
    if (step === 2) { offer = S.eligibleOffer(subtotal()); step = 3; render(); return; }
    if (step === 3) { placeOrder(); }
  }

  function detect() {
    if (!navigator.geolocation) { toast("Your browser can't share location — pick an area instead"); return; }
    locating = true; render();
    navigator.geolocation.getCurrentPosition(function (pos) {
      locating = false;
      var km = S.distanceKm(pos.coords.latitude, pos.coords.longitude);
      var dv = S.deliveryFor(km);
      S.addAddress({
        label: "Detected location",
        line: "Pinned location (" + pos.coords.latitude.toFixed(4) + ", " + pos.coords.longitude.toFixed(4) + ")",
        area: km <= S.FREE_RADIUS_KM ? "Within free-delivery radius" : "Approx " + km.toFixed(1) + " km from kitchen",
        km: km
      });
      var acc = S.current();
      chosenAddr = acc.addresses[acc.addresses.length - 1];
      delivery = dv;
      render();
      toast(dv.inRange
        ? (dv.free ? "You're in the free-delivery zone" : "About " + km.toFixed(1) + " km — " + money(dv.fee) + " by " + dv.partner)
        : "That's outside our delivery range");
    }, function () {
      locating = false; render();
      toast("Couldn't get your location — pick your area instead");
    }, { enableHighAccuracy: true, timeout: 9000 });
  }

  function placeOrder() {
    var acc = S.current();
    var d = discount();
    placed = {
      id: "RB-" + Date.now().toString(36).toUpperCase().slice(-6),
      placed: Date.now(),
      items: cartItems().map(function (i) { return { id: i.id, name: i.name, qty: i.qty, price: i.price }; }),
      subtotal: subtotal(),
      discount: d,
      offer: d ? { code: offer.code, label: offer.label, pct: offer.pct } : null,
      delivery: {
        km: delivery ? Math.round(delivery.km * 10) / 10 : null,
        fee: deliveryFee(),
        partner: delivery ? delivery.partner : null
      },
      total: grand(),
      address: { line: chosenAddr.line, area: chosenAddr.area },
      name: acc.name,
      phone: acc.phone,
      pay: payMode,
      status: "pending"
    };
    S.addOrder(placed);
    window.Rangat.clearCart();
    A.syncNav();
    step = 4;
    render();
  }

  /* Reopen a placed-but-unsent order at its confirmation step. */
  function resume(orderId) {
    var o = S.getOrder(orderId);
    if (!o) { toast("That order is no longer saved"); return; }
    placed = o;
    step = 4;
    render();
    el("ckOvl").classList.add("open");
  }

  window.RangatCheckout = { open: open, resume: resume };
})();
