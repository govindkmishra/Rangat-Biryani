/* Rangat Biryani — checkout: address + location, offers, delivery pricing, review */
(function () {
  "use strict";
  var S = window.RangatStore;
  var A = window.RangatAccount;
  var PHONE = "919870543242";

  function el(id) { return document.getElementById(id); }
  var money = A.money, esc = A.esc, toast = A.toast;

  var step = 1;                 // 1 address · 2 offer · 3 review · 4 done
  var chosenAddr = null;
  var delivery = null;
  var offer = null;
  var offerOn = true;
  var payMode = "cod";
  var locating = false;
  var placed = null;

  function cartItems() {
    var c = window.Rangat.cart;
    return Object.keys(c).map(function (k) { return c[k]; });
  }
  function subtotal() { return window.Rangat.subtotal(); }

  function discount() {
    if (!offer || !offerOn || !offer.eligible) return 0;
    return offer.kind === "flat" ? offer.amount : Math.round(subtotal() * offer.pct / 100);
  }
  function deliveryFee() {
    return delivery && delivery.inRange && delivery.fee ? delivery.fee : 0;
  }
  function grand() { return Math.max(0, subtotal() - discount()) + deliveryFee(); }

  /* ---------------- open / close ---------------- */
  function open() {
    if (!cartItems().length) return;
    if (!S.isLoggedIn()) {
      A.openAuth("login", function () { open(); });
      return;
    }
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
    var labels = ["Address", "Offer", "Review", "Done"];
    var rail = labels.map(function (l, i) {
      var n = i + 1;
      return '<span class="ck-step' + (step === n ? " on" : step > n ? " done" : "") + '">' +
        '<b>' + (step > n ? "✓" : n) + "</b>" + l + "</span>";
    }).join("");

    var body =
      step === 1 ? stepAddress() :
      step === 2 ? stepOffer() :
      step === 3 ? stepReview() : stepDone();

    el("ckOvl").innerHTML =
      '<div class="scrim" data-xck></div>' +
      '<div class="card-m ck-card" role="dialog" aria-label="Checkout">' +
        '<button class="x" data-xck aria-label="Close">✕</button>' +
        '<div class="ck-rail">' + rail + "</div>" +
        '<div class="ck-body">' + body + "</div>" +
        (step < 4 ? '<div class="ck-bar">' + bar() + "</div>" : "") +
      "</div>";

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

    return '<h3>Where should it go?</h3>' +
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

  /* ---- step 2: offers ---- */
  function stepOffer() {
    var sub = subtotal();
    var d = offer.kind === "flat" ? offer.amount : Math.round(sub * offer.pct / 100);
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
        ? '<p class="acct-fine">The 25% is single-use. After this order every order gets the standing 10%, and orders over ₹1,500 can take ₹250 flat instead — whichever is bigger.</p>'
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

  /* ---- step 3: review ---- */
  function stepReview() {
    var items = cartItems().map(function (i) {
      return "<li><span>" + i.qty + "× " + esc(i.name) + "</span><span>" + money(i.qty * i.price) + "</span></li>";
    }).join("");
    return "<h3>Check it over</h3>" +
      '<ul class="ck-list">' + items + "</ul>" +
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
      '<p class="acct-fine">We confirm every order on WhatsApp before the degchi goes on. Fresh dum takes about an hour.</p>';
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
        "<h3>Order " + esc(o.id) + " is in</h3>" +
        '<p class="ck-sub">Send it across on WhatsApp and we\'ll confirm within a few minutes.</p>' +
        '<div class="ck-sums standalone">' +
          '<div><span>Subtotal</span><span>' + money(o.subtotal) + "</span></div>" +
          (o.discount ? '<div class="cut"><span>' + esc(o.offer.label) + "</span><span>−" + money(o.discount) + "</span></div>" : "") +
          "<div><span>Delivery" + (o.delivery.partner ? " · " + esc(o.delivery.partner) : "") + "</span><span>" +
            (o.delivery.fee ? money(o.delivery.fee) : '<em class="free">FREE</em>') + "</span></div>" +
          '<div class="tot"><span>Payable ' + (o.pay === "cod" ? "in cash" : "by UPI") + "</span><span>" + money(o.total) + "</span></div>" +
        "</div>" +
        '<a class="btn btn-red btn-lg" id="ckWa" href="' + waLink(o) + '" target="_blank" rel="noopener">Send on WhatsApp</a>' +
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

    if (step === 2) {
      var t = el("ckOfferOn");
      if (t) t.addEventListener("change", function () { offerOn = t.checked; render(); });
    }

    if (step === 3) {
      el("ckOvl").querySelectorAll('input[name="ckpay"]').forEach(function (r) {
        r.addEventListener("change", function () { payMode = r.value; render(); });
      });
    }

    if (step === 4) {
      el("ckOrders").addEventListener("click", function () {
        close(); A.openAccount("orders");
      });
    }
  }

  function advance() {
    if (step === 1) {
      if (!chosenAddr) { toast("Pick or add a delivery address"); return; }
      if (delivery && !delivery.inRange) { toast("That address is outside our range — call the kitchen"); return; }
      offer = S.eligibleOffer(subtotal());
      step = 2; render(); return;
    }
    if (step === 2) { step = 3; render(); return; }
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
      items: cartItems().map(function (i) { return { name: i.name, qty: i.qty, price: i.price }; }),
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
      pay: payMode
    };
    S.addOrder(placed);
    window.Rangat.clearCart();
    A.syncNav();
    step = 4;
    render();
  }

  window.RangatCheckout = { open: open };
})();
