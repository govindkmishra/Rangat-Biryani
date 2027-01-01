// Starting menu. Prices are the DIRECT prices in "Menu Data" column R of the
// Rangat Biryani Kitchen Management sheet, read on 1 Jan 2027.
// After first launch the kitchen edits the menu in the dashboard, not here.
// diet: nonveg | egg | veg
const DRINK = { id: 'drink', name: 'Cold drink', options: ['Pepsi', 'Coke', 'Thums Up'] };
const LEAVE_OUT = ['No onion', 'No raita'];
const BIRYANI_ADDONS = ['boondi-raita', 'boiled-egg', 'chicken-pc', 'onion-salad'];

export const SECTIONS = [
  { id: 'degchi', name: 'From the Degchi', note: 'Chicken dum biryani. Fresh dum every evening.' },
  { id: 'combos', name: 'Rangat Combos', note: 'About 25% below the same dishes bought separately.' },
  { id: 'curry', name: 'From the Curry Pot', note: 'Slow-cooked with whole spices.' },
  { id: 'starters', name: 'Starters', note: 'Hot off the tawa.' },
  { id: 'egg', name: 'Egg Specials', note: 'Even eggs deserve royal treatment.' },
  { id: 'maggi', name: 'Maggi Mehfil', note: 'Two packs in every bowl.' },
  { id: 'rice-roti', name: 'Rice & Roti', note: '', compact: true },
  { id: 'addons', name: 'Add-ons & Extras', note: '', compact: true },
];

const I = (section, id, name, price, diet, desc = '', x = {}) => ({
  id, section, name, price, diet, desc, serves: '', tag: '', img: `/img/${x.photo || id}.webp`,
  available: true, combo: section === 'combos', variants: [], choices: [], leaveOut: [], addons: [], leadMins: 0, ...x,
});

export const MENU = [
  I('degchi', 'nawabs-feast', "Nawab's Feast", 269, 'nonveg', '500g chicken dum biryani, 4 tender pieces, 1 boiled egg, raita and onion slices.', { serves: '2-3', tag: 'Most popular', leaveOut: LEAVE_OUT, addons: BIRYANI_ADDONS }),
  I('degchi', 'solo-rangat', 'Solo Rangat', 149, 'nonveg', '300g chicken dum biryani, 2 tender pieces, 1 boiled egg, raita and onion slices.', { serves: '1', leaveOut: LEAVE_OUT, addons: BIRYANI_ADDONS }),
  I('degchi', 'mini-bowl', 'Rangat Mini Bowl', 99, 'nonveg', '200g chicken dum biryani, 1 tender piece, raita and onion slices.', { serves: '1', tag: 'New', leaveOut: LEAVE_OUT, addons: BIRYANI_ADDONS }),
  I('degchi', 'rangat-table', 'The Rangat Table', 499, 'nonveg', '1kg chicken dum biryani, 6 tender pieces, 2 boiled eggs, raita and onion slices.', { serves: '4-5', tag: 'Family size', leaveOut: LEAVE_OUT, addons: BIRYANI_ADDONS }),
  I('degchi', 'office-darbar', 'Office Darbar Pack', 949, 'nonveg', '2kg chicken dum biryani, 12 tender pieces, 4 eggs, raita and onion slices. Order 2 hours ahead.', { serves: '8-10', tag: 'Bulk order', leadMins: 120, leaveOut: LEAVE_OUT, addons: BIRYANI_ADDONS }),

  I('combos', 'solo-kebab-combo', 'Solo Kebab Combo', 219, 'nonveg', 'Solo Rangat (300g, 2 pieces, 1 egg), 3 Shahi Seekh Kebabs and a chilled cold drink.', { serves: '1', tag: 'For one', choices: [DRINK] }),
  I('combos', 'nawab-duo', 'Nawab Duo', 329, 'nonveg', "Nawab's Feast (500g, 4 pieces, 1 egg), 3 Shahi Seekh Kebabs and 2 cold drinks.", { serves: '2', tag: 'Dinner for two', choices: [{ ...DRINK, name: 'Cold drinks (2)' }] }),
  I('combos', 'dastarkhwan', 'The Dastarkhwan', 629, 'nonveg', "Nawab's Feast, Shahi Chicken Curry (4 pieces), 8 butter rotis and 4 gulab jamuns.", { serves: '4', tag: 'Family feast' }),

  I('curry', 'shahi-chicken-curry', 'Shahi Chicken Curry', 179, 'nonveg', 'Rich onion-tomato gravy, slow-cooked with whole spices.', {
    photo: 'curry-half', addons: ['butter-roti', 'tawa-roti', 'basmati-rice', 'onion-salad'],
    variants: [
      { id: 'solo', name: 'Solo', img: '/img/curry-solo.webp', detail: '2 pieces', serves: '1', price: 179 },
      { id: 'half', name: 'Half', img: '/img/curry-half.webp', detail: '4 pieces', serves: '1-2', price: 329 },
      { id: 'full', name: 'Full', img: '/img/curry-full.webp', detail: '8 pieces', serves: '3-4', price: 629 },
    ] }),
  I('starters', 'seekh-kebab', 'Shahi Seekh Kebab', 219, 'nonveg', '6 seekh kebabs, char-finished on an iron tawa. Served with mint chutney.', { serves: '1-2' }),

  I('egg', 'egg-biryani', 'Rangat Egg Biryani', 129, 'egg', '300g saffron dum rice with 2 whole eggs, slow-cooked.', { serves: '1', tag: 'Must try', addons: ['boondi-raita', 'boiled-egg', 'onion-salad'] }),
  I('egg', 'egg-curry', 'Mughlai Egg Curry', 169, 'egg', '2 boiled eggs in rich onion-tomato masala with capsicum.', { serves: '1', tag: "Chef's special", addons: ['butter-roti', 'tawa-roti', 'basmati-rice'] }),
  I('egg', 'egg-bhurji', 'Nawabi Egg Bhurji', 129, 'egg', '3 eggs, desi-spiced scramble with onion, tomato, capsicum and green chilli.', { serves: '1', addons: ['butter-roti', 'tawa-roti'] }),
  I('egg', 'masala-omelette', 'Rangat Masala Omelette', 89, 'egg', '3 eggs with onion, tomato, chilli, capsicum and coriander.', { serves: '1' }),
  I('egg', 'cheese-bread-omelette', 'Rangat Cheese Bread Omelette', 89, 'egg', '2 eggs, masala bread omelette with melted cheese.', { serves: '1' }),
  I('egg', 'bread-omelette', 'Rangat Bread Omelette', 69, 'egg', '2 eggs, masala bread omelette loaded with onion, tomato, chilli and capsicum.', { serves: '1', tag: 'Must try' }),

  I('maggi', 'classic-maggi', 'Classic Rangat Maggi', 99, 'veg', '2 packs, garlic butter tadka, coriander and green chilli.', { serves: '1-2' }),
  I('maggi', 'butter-masala-maggi', 'Butter Masala Maggi', 129, 'veg', '2 packs in tomato, onion and capsicum masala with a butter swirl.', { serves: '1-2' }),
  I('maggi', 'egg-bhurji-maggi', 'Egg Bhurji Maggi', 139, 'egg', '2 packs with spicy bhurji from 2 fresh eggs.', { serves: '1-2', tag: 'Must try' }),
  I('maggi', 'cheese-burst-maggi', 'Cheese Burst Maggi', 159, 'veg', '2 packs with double cheese and melted butter.', { serves: '1-2' }),
  I('maggi', 'chicken-tikka-maggi', 'Chicken Tikka Maggi', 179, 'nonveg', '2 packs with our chicken tikka and house masala.', { serves: '1-2' }),

  I('rice-roti', 'basmati-rice', 'Steamed Basmati Rice', 99, 'veg'),
  I('rice-roti', 'jeera-rice', 'Sahi Jeera Rice', 149, 'veg'),
  I('rice-roti', 'tawa-roti', 'Tawa Roti', 15, 'veg', '1 pc'),
  I('rice-roti', 'butter-roti', 'Tawa Butter Roti', 20, 'veg', '1 pc', { photo: 'tawa-roti-butter' }),
  I('rice-roti', 'ghee-roti', 'Tawa Ghee Roti', 25, 'veg', '1 pc', { photo: 'tawa-roti-ghee' }),

  I('addons', 'boondi-raita', 'Boondi Raita', 20, 'veg', '', { photo: 'raita' }),
  I('addons', 'onion-salad', 'Onion-Lemon Salad', 20, 'veg'),
  I('addons', 'boiled-egg', 'Boiled Egg', 20, 'egg', '1 pc'),
  I('addons', 'chicken-pc', 'Chicken Piece', 69, 'nonveg', '1 pc', { photo: 'chicken-piece' }),
  I('addons', 'gulab-jamun', 'Gulab Jamun', 20, 'veg', '1 pc'),
  I('addons', 'cold-drink', 'Cold Drink', 30, 'veg', '', { choices: [DRINK] }),
];
