/* Rangat Biryani — menu data. Source: Menu Data tab, Rangat Biryani Kitchen Management sheet (Dec 2026) */
window.RANGAT_MENU = {
  sections: [
    {
      id: "degchi", name: "From the Degchi", kicker: "Chicken Dum Biryani",
      note: "Fresh dum every shift. Never reheated.",
      items: [
        { id: "mini-bowl", name: "Rangat Mini Bowl", price: 139, serves: "Serves 1", veg: false, tag: "New",
          desc: "Our real saffron dum biryani, sized for one. 1 tender chicken piece in 200g of amber-gold basmati, served with raita &amp; onion.",
          img: "assets/img/solo-rangat.jpg" },
        { id: "solo-rangat", name: "Solo Rangat", price: 179, serves: "Serves 1", veg: false,
          desc: "300gm chicken dum biryani with 2 tender pieces, 1 boiled egg, raita &amp; onion slices.",
          img: "assets/img/solo-rangat.jpg" },
        { id: "nawabs-feast", name: "Nawab’s Feast", price: 329, serves: "Serves 2–3", veg: false, tag: "Most Popular",
          desc: "500gm chicken dum biryani with 4 tender pieces, 1 boiled egg, raita &amp; onion slices.",
          img: "assets/img/nawab-feast.jpg" },
        { id: "rangat-table", name: "The Rangat Table", price: 649, serves: "Serves 4–5", veg: false, tag: "Family Size",
          desc: "1kg chicken dum biryani with 6 tender pieces, 2 eggs, raita &amp; onion slices. Full family dinner.",
          img: "assets/img/rangat-table.jpg" },
        { id: "office-darbar", name: "Office Darbar Pack", price: 1199, serves: "Serves 8–10", veg: false, tag: "Bulk Order",
          desc: "2.4kg chicken dum biryani, 16 tender pieces, 4 eggs, raita &amp; onion slices. Team lunches to house parties.",
          img: "assets/img/office-darbar.jpg" }
      ]
    },
    {
      id: "combos", name: "Direct-Only Combos", kicker: "Only when you order here — limited time",
      note: "Not available on any delivery app.",
      items: [
        { id: "rangat-199", name: "The Rangat 199", price: 199, serves: "Serves 1", veg: false, tag: "Direct Only",
          desc: "Solo Rangat (300g, 2 pieces, 1 egg, raita &amp; onion) with a chilled cold drink. Our classic, for one.",
          img: "assets/img/solo-rangat.jpg" },
        { id: "lunch-mini", name: "Lunch Mini", price: 149, serves: "Serves 1", veg: false, tag: "Lunch Only",
          desc: "Rangat Mini Bowl (200g, 1 piece, raita &amp; onion) with a cold drink. Available 12–4 PM.",
          img: "assets/img/solo-rangat.jpg" },
        { id: "solo-kebab-combo", name: "Solo Kebab Combo", price: 299, serves: "Serves 1", veg: false, tag: "Direct Only",
          desc: "Solo Rangat biryani (300g, 2 pieces, 1 egg, raita &amp; onion) + 3 Shahi Seekh Kebabs + a chilled cold drink.",
          img: "assets/img/seekh-kebab.jpg" },
        { id: "egg-curry-meal", name: "Mughlai Egg Curry Meal", price: 249, serves: "Serves 1", veg: false, tag: "Direct Only",
          desc: "Mughlai Egg Curry (2 eggs) with 4 butter tawa rotis and onion-lemon salad. A complete meal for one.",
          img: "assets/img/egg-curry.jpg" },
        { id: "shahi-curry-meal", name: "Shahi Curry Meal", price: 269, serves: "Serves 1", veg: false, tag: "Direct Only",
          desc: "Shahi Chicken Curry (2 pieces) with 4 butter tawa rotis and a gulab jamun to finish.",
          img: "assets/img/chicken-curry.jpg" },
        { id: "late-night-fix", name: "Late-Night Fix", price: 159, serves: "Serves 1", veg: false, tag: "Late Night",
          desc: "Egg Bhurji Maggi with a chilled cold drink. Available after 10 PM.",
          img: "assets/img/egg-bhurji-maggi.jpg" },
        { id: "nawab-duo", name: "Nawab Duo", price: 449, serves: "Serves 2", veg: false, tag: "For Two",
          desc: "Nawab’s Feast (500g, 4 pieces) with 3 Shahi Seekh Kebabs and 2 cold drinks. Dinner for two.",
          img: "assets/img/nawab-feast.jpg" },
        { id: "sunday-dawat", name: "Sunday Dawat", price: 849, serves: "Serves 4–5", veg: false, tag: "Family Feast",
          desc: "The Rangat Table (1kg, 6 pieces) with 6 Shahi Seekh Kebabs and 4 gulab jamuns. Weekends only.",
          img: "assets/img/rangat-table.jpg" }
      ]
    },
    {
      id: "curry", name: "From the Curry Pot", kicker: "Slow-cooked with whole spices",
      items: [
        { id: "curry-solo", name: "Shahi Chicken Curry — Solo", price: 199, serves: "Serves 1", veg: false,
          desc: "2 pieces in rich onion-tomato gravy, slow-cooked with whole spices.",
          img: "assets/img/chicken-curry.jpg" },
        { id: "curry-half", name: "Shahi Chicken Curry — Half", price: 379, serves: "Serves 1–2", veg: false,
          desc: "4 pieces, in rich onion-tomato gravy, slow-cooked with whole spices.",
          img: "assets/img/chicken-curry.jpg" },
        { id: "curry-full", name: "Shahi Chicken Curry — Full", price: 699, serves: "Serves 3–4", veg: false,
          desc: "8 pieces, family-size pot in rich onion-tomato gravy, slow-cooked with whole spices.",
          img: "assets/img/chicken-curry.jpg" }
      ]
    },
    {
      id: "egg", name: "Egg Specials", kicker: "Because even eggs deserve royal treatment",
      items: [
        { id: "egg-biryani", name: "Rangat Egg Biryani", price: 169, serves: "Serves 1", veg: false, tag: "Must Try",
          desc: "2 whole eggs, slow-cooked in saffron dum rice because even eggs deserve royal treatment.",
          img: "assets/img/egg-biryani.jpg" },
        { id: "egg-curry", name: "Mughlai Egg Curry", price: 199, serves: "Serves 1", veg: false, tag: "Chef Special",
          desc: "2 boiled eggs in rich, slow-cooked onion-tomato masala with slices of capsicum.",
          img: "assets/img/egg-curry.jpg" },
        { id: "bread-omelette", name: "Rangat Bread Omelette", price: 79, serves: "Serves 1", veg: false, tag: "Must Try",
          desc: "2 eggs, masala bread omelette loaded with onions, chillies, tomatoes, capsicum &amp; fresh coriander.",
          img: "assets/img/bread-omelette.jpg" },
        { id: "cheese-bread-omelette", name: "Rangat Cheese Bread Omelette", price: 99, serves: "Serves 1", veg: false,
          desc: "2 eggs, masala bread omelette with melted cheese, onions, chillies, tomatoes, capsicum &amp; fresh coriander.",
          img: "assets/img/cheese-bread-omelette.jpg" },
        { id: "masala-omelette", name: "Rangat Masala Omelette", price: 99, serves: "Serves 1", veg: false,
          desc: "A hearty 3 eggs omelette with finely chopped onion, tomato, green chillies, capsicum and fresh coriander.",
          img: "assets/img/masala-omelette.jpg" },
        { id: "egg-bhurji", name: "Nawabi Egg Bhurji", price: 149, serves: "Serves 1", veg: false, tag: "Must Try",
          desc: "3 eggs, desi spiced scrambled eggs with onions, tomatoes, capsicum &amp; green chillies.",
          img: "assets/img/egg-bhurji.jpg" }
      ]
    },
    {
      id: "starters", name: "Starters", kicker: "Char-finished on iron tawa",
      items: [
        { id: "seekh-kebab", name: "Shahi Seekh Kebab", price: 249, serves: "Serves 1–2", veg: false,
          desc: "6 seekh kebabs, char-finished on iron tawa. Served with mint chutney.",
          img: "assets/img/seekh-kebab.jpg" },
        { id: "chicken-burger", name: "Rangat Chicken Burger", price: 129, serves: "Serves 1", veg: false, tag: "Must Try",
          desc: "Crispy chicken patty, tawa-toasted bun, house chutney mayo, fresh onion rings, lettuce &amp; a hit of green chilli.",
          img: "assets/img/chicken-burger.jpg" },
        { id: "cheese-chicken-burger", name: "Rangat Cheese Chicken Burger", price: 159, serves: "Serves 1", veg: false,
          desc: "Crispy chicken patty under a melted cheese blanket, tawa-toasted bun, house chutney mayo, pickled onion &amp; jalapeño.",
          img: "assets/img/cheese-chicken-burger.jpg" }
      ]
    },
    {
      id: "maggi", name: "Maggi Mehfil", kicker: "Two packs, cooked properly",
      items: [
        { id: "classic-maggi", name: "Classic Rangat Maggi", price: 99, serves: "Serves 1–2", veg: true,
          desc: "2 packs of Maggi noodles cooked with aromatic garlic butter tadka, fresh coriander and a kick of green chilli.",
          img: "assets/img/classic-maggi.jpg" },
        { id: "butter-masala-maggi", name: "Butter Masala Maggi", price: 129, serves: "Serves 1–2", veg: true,
          desc: "2 packs of Maggi noodles tossed in a slow cooked tomato, onion, capsicum and carrot masala, finished with a buttery swirl.",
          img: "assets/img/butter-masala-maggi.jpg" },
        { id: "cheese-burst-maggi", name: "Cheese Burst Maggi", price: 159, serves: "Serves 1–2", veg: true,
          desc: "2 packs Maggi noodles loaded with double cheese, melted butter and a flavorful herb finish.",
          img: "assets/img/cheese-burst-maggi.jpg" },
        { id: "egg-bhurji-maggi", name: "Egg Bhurji Maggi", price: 149, serves: "Serves 1–2", veg: false, tag: "Must Try",
          desc: "2 packs of Maggi noodles tossed with spicy homemade egg bhurji made from 2 fresh eggs, onion, tomato and flavorful Indian spices.",
          img: "assets/img/egg-bhurji-maggi.jpg" },
        { id: "chicken-tikka-maggi", name: "Chicken Tikka Maggi", price: 169, serves: "Serves 1–2", veg: false,
          desc: "2 packs Maggi tossed with pieces of our own Rangat chicken tikka, butter and the house masala.",
          img: "assets/img/chicken-tikka-maggi.jpg" }
      ]
    },
    {
      id: "rice-roti", name: "Rice &amp; Roti", kicker: "Hot off the tawa", compact: true,
      items: [
        { id: "tawa-roti", name: "Tawa Roti", price: 15, veg: true, img: "assets/img/tawa-roti.jpg" },
        { id: "butter-roti", name: "Tawa Butter Roti", price: 20, veg: true, img: "assets/img/tawa-roti-butter.jpg" },
        { id: "ghee-roti", name: "Tawa Ghee Roti", price: 25, veg: true, img: "assets/img/tawa-roti-ghee.jpg" },
        { id: "basmati-rice", name: "Steamed Basmati Rice", price: 99, veg: true, img: "assets/img/basmati-rice.jpg" },
        { id: "jeera-rice", name: "Sahi Jeera Rice", price: 149, veg: true, img: "assets/img/jeera-rice.jpg" }
      ]
    },
    {
      id: "addons", name: "Add-Ons &amp; Extras", kicker: "Round it off", compact: true,
      items: [
        { id: "boondi-raita", name: "Boondi Raita", price: 20, veg: true, img: "assets/img/raita.jpg" },
        { id: "boiled-egg", name: "Boiled Egg (1 pc)", price: 20, veg: false, img: "assets/img/boiled-egg.jpg" },
        { id: "chicken-pc", name: "Chicken (1 pc)", price: 69, veg: false, img: "assets/img/chicken-piece.jpg" },
        { id: "onion-salad", name: "Onion-Lemon Salad", price: 20, veg: true, img: "assets/img/onion-salad.jpg" },
        { id: "gulab-jamun", name: "Gulab Jamun (1 pc)", price: 20, veg: true, img: "assets/img/gulab-jamun.jpg" },
        { id: "cold-drink", name: "Cold Drink", price: 30, veg: true, note: "Pepsi / Coke / Thums Up", img: "assets/img/cold-drink.jpg" }
      ]
    }
  ]
};
