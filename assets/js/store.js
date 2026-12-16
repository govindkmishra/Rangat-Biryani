/* Rangat Biryani — client-side data store.
   NOTE: this is a static site with no backend. Accounts, addresses and orders
   live in localStorage on the customer's own device. Good enough to demo the
   full flow and to run a small kitchen; NOT real authentication. See README. */
(function () {
  "use strict";

  var K_ACC = "rangat_accounts_v1";
  var K_SESSION = "rangat_session_v1";

  /* Kitchen: E-Block, Mansaram Park, Uttam Nagar, New Delhi 110059 */
  var KITCHEN = { lat: 28.6215, lng: 77.0565 };
  var FREE_RADIUS_KM = 2;

  /* Fallback list when the browser refuses geolocation. Distances are
     straight-line estimates from the kitchen, rounded conservatively. */
  var AREAS = [
    { name: "Mansaram Park / Uttam Nagar East", km: 0.8 },
    { name: "Uttam Nagar West", km: 1.6 },
    { name: "Bindapur", km: 2.4 },
    { name: "Dwarka Mor", km: 3.2 },
    { name: "Nawada / Mohan Garden", km: 4.1 },
    { name: "Janakpuri", km: 5.5 },
    { name: "Vikaspuri", km: 6.4 },
    { name: "Dwarka Sector 6", km: 8.5 },
    { name: "Rajouri Garden", km: 10.5 },
    { name: "Somewhere else in Delhi", km: 13 }
  ];

  /* Delivery partners by distance band. Fares are the kitchen's published
     estimates — edit these numbers when partner pricing changes. */
  var BANDS = [
    { max: 2,  partner: "Rangat rider",  base: 0,  perKm: 0,  note: "Inside our free-delivery radius." },
    { max: 5,  partner: "Rapido",        base: 35, perKm: 9,  note: "Booked on Rapido at the time of dispatch." },
    { max: 12, partner: "Porter",        base: 65, perKm: 12, note: "Booked on Porter at the time of dispatch." }
  ];

  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; }
    catch (e) { return fallback; }
  }
  function write(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function accounts() { return read(K_ACC, {}); }
  function saveAccounts(a) { write(K_ACC, a); }

  function normalisePhone(p) { return String(p || "").replace(/\D/g, "").slice(-10); }

  /* Not security — just avoids storing the password as plain text in devtools. */
  function scramble(s) {
    var h = 5381, i;
    for (i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return "s" + h.toString(36);
  }

  var Store = {
    AREAS: AREAS,
    FREE_RADIUS_KM: FREE_RADIUS_KM,
    KITCHEN: KITCHEN,

    /* ---------- session ---------- */
    /* No sign-in: every device gets its own profile automatically, so a
       customer can order straight away. Name and mobile are asked for once,
       at checkout, and remembered for next time. */
    current: function () {
      var key = read(K_SESSION, null);
      var all = accounts();
      if (key && all[key]) return all[key];
      key = "device";
      if (!all[key]) {
        all[key] = { key: key, phone: "", name: "", email: "", addresses: [], orders: [],
          firstOfferUsed: false, joined: Date.now() };
        saveAccounts(all);
      }
      write(K_SESSION, key);
      return all[key];
    },
    saveDetails: function (name, phone) {
      return Store.update({ name: String(name || "").trim(), phone: normalisePhone(phone) });
    },
    validPhone: function (p) { return normalisePhone(p).length === 10; },
    isLoggedIn: function () { return !!Store.current(); },

    signup: function (name, phone, password, email) {
      phone = normalisePhone(phone);
      if (!name || name.trim().length < 2) return { error: "Please enter your name." };
      if (phone.length !== 10) return { error: "Enter a valid 10-digit mobile number." };
      if (!password || password.length < 4) return { error: "Password needs at least 4 characters." };
      var all = accounts();
      if (all[phone]) return { error: "That number already has an account. Sign in instead." };
      all[phone] = {
        phone: phone,
        name: name.trim(),
        email: (email || "").trim(),
        pass: scramble(password),
        addresses: [],
        orders: [],
        firstOfferUsed: false,
        joined: Date.now()
      };
      saveAccounts(all);
      write(K_SESSION, phone);
      return { account: all[phone] };
    },

    login: function (phone, password) {
      phone = normalisePhone(phone);
      var all = accounts(), acc = all[phone];
      if (!acc) return { error: "No account with that number yet. Create one below." };
      if (acc.pass !== scramble(password)) return { error: "Wrong password. Try again." };
      write(K_SESSION, phone);
      return { account: acc };
    },

    logout: function () { write(K_SESSION, null); },

    update: function (fields) {
      var acc = Store.current();
      if (!acc) return null;
      var all = accounts();
      var key = read(K_SESSION, null);
      Object.keys(fields).forEach(function (k) { all[key][k] = fields[k]; });
      saveAccounts(all);
      return all[key];
    },

    changePassword: function (oldPw, newPw) {
      var acc = Store.current();
      if (!acc) return { error: "Not signed in." };
      if (acc.pass !== scramble(oldPw)) return { error: "Current password is wrong." };
      if (!newPw || newPw.length < 4) return { error: "New password needs at least 4 characters." };
      Store.update({ pass: scramble(newPw) });
      return { ok: true };
    },

    /* ---------- addresses ---------- */
    addAddress: function (addr) {
      var acc = Store.current();
      if (!acc) return null;
      var list = acc.addresses.slice();
      addr.id = "a" + Date.now().toString(36);
      if (!list.length) addr.primary = true;
      if (addr.primary) list.forEach(function (a) { a.primary = false; });
      list.push(addr);
      return Store.update({ addresses: list });
    },
    updateAddress: function (id, fields) {
      var acc = Store.current();
      if (!acc) return null;
      var list = acc.addresses.map(function (a) {
        if (a.id !== id) return a;
        return Object.assign({}, a, fields);
      });
      if (fields.primary) list.forEach(function (a) { if (a.id !== id) a.primary = false; });
      return Store.update({ addresses: list });
    },
    removeAddress: function (id) {
      var acc = Store.current();
      if (!acc) return null;
      var list = acc.addresses.filter(function (a) { return a.id !== id; });
      if (list.length && !list.some(function (a) { return a.primary; })) list[0].primary = true;
      return Store.update({ addresses: list });
    },
    primaryAddress: function () {
      var acc = Store.current();
      if (!acc || !acc.addresses.length) return null;
      return acc.addresses.filter(function (a) { return a.primary; })[0] || acc.addresses[0];
    },

    /* ---------- orders ---------- */
    addOrder: function (order) {
      var acc = Store.current();
      if (!acc) return null;
      var list = acc.orders.slice();
      list.unshift(order);
      var patch = { orders: list };
      if (order.offer && order.offer.code === "FIRST25") patch.firstOfferUsed = true;
      return Store.update(patch);
    },
    orders: function () {
      var acc = Store.current();
      return acc ? acc.orders : [];
    },
    getOrder: function (id) {
      return Store.orders().filter(function (o) { return o.id === id; })[0] || null;
    },
    /* An order is "pending" until its WhatsApp message has actually been sent. */
    markOrderSent: function (id) {
      var acc = Store.current();
      if (!acc) return null;
      var list = acc.orders.map(function (o) {
        return o.id === id ? Object.assign({}, o, { status: "sent", sentAt: Date.now() }) : o;
      });
      return Store.update({ orders: list });
    },
    pendingOrders: function () {
      return Store.orders().filter(function (o) { return o.status !== "sent"; });
    },
    /* Unsent orders are drafts — the customer can clear them out. Sent orders
       are a record of a real transaction and stay put. */
    removeOrder: function (id) {
      var acc = Store.current();
      if (!acc) return null;
      var target = Store.getOrder(id);
      if (!target || target.status === "sent") return null;
      var list = acc.orders.filter(function (o) { return o.id !== id; });
      var patch = { orders: list };
      /* Discarding a draft that consumed the one-time offer frees it again. */
      if (target.offer && target.offer.code === "FIRST25" &&
          !list.some(function (o) { return o.offer && o.offer.code === "FIRST25"; })) {
        patch.firstOfferUsed = false;
      }
      return Store.update(patch);
    },

    /* ---------- offers ---------- */
    /* From 17 Dec 2026 direct prices are already reduced, so there is no
       standing repeat discount. 25% is once per account on the first order,
       capped at Rs 75 and not counted on combos; big orders can take a flat
       Rs 250 instead, whichever is worth more to the customer. */
    FIRST_CAP: 75,
    offerRules: function () {
      var acc = Store.current();
      var isFirst = acc && !acc.firstOfferUsed && acc.orders.length === 0;
      return [
        { code: "FIRST25", label: "25% off — first order (up to ₹75)", kind: "pct", value: 25, min: 199, cap: Store.FIRST_CAP, noCombos: true,
          note: "One-time only, on your first order. Up to ₹75 off; combos not included.", available: !!isFirst },
        { code: "BULK250", label: "₹250 off — bulk order", kind: "flat", value: 250, min: 1500,
          note: "Party trays, office lunches, big family nights.", available: true }
      ];
    },

    /* Cart value that a percentage offer counts: combos are left out. */
    nonComboSubtotal: function (subtotal) {
      var cart = (window.Rangat && window.Rangat.cart) || null;
      var menu = window.RANGAT_MENU;
      if (!cart || !menu) return subtotal;
      var combo = {};
      menu.sections.forEach(function (sec) { if (sec.id === "combos") sec.items.forEach(function (i) { combo[i.id] = true; }); });
      return Object.keys(cart).reduce(function (s, k) {
        var i = cart[k]; return combo[i.id] ? s : s + i.qty * i.price;
      }, 0);
    },

    offerValue: function (rule, subtotal) {
      if (!rule) return 0;
      if (rule.kind === "flat") return rule.value;
      var base = rule.noCombos ? Store.nonComboSubtotal(subtotal) : subtotal;
      var v = Math.round(base * rule.value / 100);
      return rule.cap ? Math.min(v, rule.cap) : v;
    },

    /* Best offer the cart currently qualifies for. */
    eligibleOffer: function (subtotal) {
      if (!Store.current()) return null;
      var rules = Store.offerRules().filter(function (r) { return r.available; });
      var qualifying = rules.filter(function (r) { return subtotal >= r.min; });

      if (qualifying.length) {
        var best = qualifying.reduce(function (a, b) {
          return Store.offerValue(b, subtotal) > Store.offerValue(a, subtotal) ? b : a;
        });
        return {
          code: best.code, label: best.label, kind: best.kind, pct: best.kind === "pct" ? best.value : 0, cap: best.cap || 0, noCombos: !!best.noCombos,
          amount: Store.offerValue(best, subtotal), min: best.min, note: best.note,
          eligible: true, blocker: ""
        };
      }

      /* Nothing qualifies yet — show the closest one and what's missing. */
      var near = rules.sort(function (a, b) { return a.min - b.min; })[0];
      if (!near) return null;
      return {
        code: near.code, label: near.label, kind: near.kind, pct: near.kind === "pct" ? near.value : 0,
        amount: 0, min: near.min, note: near.note, eligible: false,
        blocker: "Add ₹" + (near.min - subtotal) + " more to use this offer."
      };
    },

    /* Offers the cart does NOT currently use — shown so people can see what's
       one step away. */
    otherOffers: function (subtotal, activeCode) {
      return Store.offerRules().filter(function (r) {
        return r.available && r.code !== activeCode;
      }).map(function (r) {
        return {
          code: r.code, label: r.label, min: r.min, note: r.note,
          amount: Store.offerValue(r, subtotal),
          reachable: subtotal >= r.min,
          short: Math.max(0, r.min - subtotal)
        };
      });
    },

    /* ---------- savings vs the aggregator apps ----------
       Delivery apps list restaurant menus above the counter price to absorb
       their commission, then add platform and handling fees on top. These are
       the kitchen's own working estimates, not published figures — they are
       labelled as estimates everywhere they appear. */
    APP_MARKUP: 0.20,
    APP_FEES: 15,
    appEquivalent: function (subtotal) {
      return Math.round(subtotal * (1 + Store.APP_MARKUP)) + Store.APP_FEES;
    },
    savingsVsApps: function (subtotal, payable) {
      return Math.max(0, Store.appEquivalent(subtotal) - payable);
    },

    /* ---------- distance + delivery ---------- */
    distanceKm: function (lat, lng) {
      var R = 6371, toRad = Math.PI / 180;
      var dLat = (lat - KITCHEN.lat) * toRad;
      var dLng = (lng - KITCHEN.lng) * toRad;
      var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(KITCHEN.lat * toRad) * Math.cos(lat * toRad) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2);
      return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    },

    deliveryFor: function (km) {
      if (km == null) return null;
      var i, b;
      for (i = 0; i < BANDS.length; i++) {
        b = BANDS[i];
        if (km <= b.max) {
          if (b.perKm === 0) {
            return { km: km, fee: 0, partner: b.partner, free: true, note: b.note, inRange: true };
          }
          var billable = Math.max(0, Math.ceil(km - BANDS[i - 1].max));
          return {
            km: km,
            fee: b.base + billable * b.perKm,
            partner: b.partner,
            free: false,
            note: b.note,
            inRange: true
          };
        }
      }
      return {
        km: km, fee: null, partner: null, free: false, inRange: false,
        note: "Beyond our delivery range. Call the kitchen and we'll see what we can arrange."
      };
    }
  };

  window.RangatStore = Store;
})();
