import { BoardArticleCategory } from '../src/libs/enums/board-article.enum';
import { MemberStatus, MemberType } from '../src/libs/enums/member.enum';

/**
 * ACCOUNTS: all people and stores are made up. example.com can not receive mail, so nobody else gets our emails.
 * every password below is for local testing only
 **/
export const seedMembers = [
	{
		key: 'admin',
		memberType: MemberType.ADMIN,
		memberEmail: 'admin@gmail.com',
		memberFullName: 'Clicon Admin',
		password: 'admin1234',
	},
	{
		key: 'northgate',
		memberType: MemberType.SELLER,
		memberEmail: 'northgate@example.com',
		memberFullName: 'Marcus Hale',
		memberPhone: '+1-206-555-0142',
		memberStoreName: 'Northgate Mobile',
		memberStoreDesc:
			'Phones and everything that charges them. We open and test every device before it leaves our shop in Seattle.',
		password: 'seller1234',
		joinedDaysAgo: 420,
	},
	{
		key: 'solberg',
		memberType: MemberType.SELLER,
		memberEmail: 'solberg@example.com',
		memberFullName: 'Ingrid Solberg',
		memberPhone: '+1-612-555-0117',
		memberStoreName: 'Solberg Desk Co.',
		memberStoreDesc: 'Laptops, screens and the small things that make a desk a good place to work.',
		password: 'seller1234',
		joinedDaysAgo: 390,
	},
	{
		key: 'loudroom',
		memberType: MemberType.SELLER,
		memberEmail: 'loudroom@example.com',
		memberFullName: 'Tomas Rivera',
		memberPhone: '+1-512-555-0163',
		memberStoreName: 'Loud Room Audio',
		memberStoreDesc: 'Headphones, speakers and TVs, picked by two former sound engineers from Austin.',
		password: 'seller1234',
		joinedDaysAgo: 365,
	},
	{
		key: 'secondplayer',
		memberType: MemberType.SELLER,
		memberEmail: 'secondplayer@example.com',
		memberFullName: 'Priya Raman',
		memberPhone: '+1-408-555-0129',
		memberStoreName: 'Second Player',
		memberStoreDesc: 'Consoles, controllers and gear for people who say "one more round" and mean three.',
		password: 'seller1234',
		joinedDaysAgo: 340,
	},
	{
		key: 'fieldnote',
		memberType: MemberType.SELLER,
		memberEmail: 'fieldnote@example.com',
		memberFullName: 'Hana Kimura',
		memberPhone: '+1-303-555-0188',
		memberStoreName: 'Fieldnote Supply',
		memberStoreDesc: 'Cameras, bags, watches and navigation for people who like to be outside. Based in Denver.',
		password: 'seller1234',
		joinedDaysAgo: 310,
	},
	{
		key: 'hearth',
		memberType: MemberType.SELLER,
		memberEmail: 'hearth@example.com',
		memberFullName: 'Walter Osei',
		memberPhone: '+1-215-555-0136',
		memberStoreName: 'Hearth & Volt',
		memberStoreDesc: 'Kitchen, cleaning and climate. Fewer appliances, but the ones we would buy again.',
		password: 'seller1234',
		joinedDaysAgo: 280,
	},
	{
		key: 'brightwire',
		memberType: MemberType.SELLER,
		memberStatus: MemberStatus.PENDING,
		memberEmail: 'brightwire@example.com',
		memberFullName: 'Luca Moretti',
		memberPhone: '+1-718-555-0154',
		memberStoreName: 'Brightwire Outlet',
		memberStoreDesc: 'Cables, adapters and lamps from closed offices, cleaned and tested.',
		password: 'seller1234',
		joinedDaysAgo: 2,
	},
];
/** the stores with products, in the order of their first sale **/
export const seedStores = ['northgate', 'solberg', 'loudroom', 'secondplayer', 'fieldnote', 'hearth'];

export interface SeedCustomer {
	name: string;
	phone: string;
	address: string;
	city: string;
	region: string;
	zipCode: string;
	country?: string; // United States when left out
	joinedDaysAgo: number;
	unverified?: boolean; // the verify email page can be tried with this account
}

/** the email is first.last@example.com. The first one has orders in every state **/
export const seedCustomers: SeedCustomer[] = [
	['Emma Larsson', '+1-206-555-0171', '418 Alder Street, Apt 5', 'Seattle', 'Washington', '98104', 410],
	['Daniel Okafor', '+1-312-555-0124', '2207 W Berteau Ave', 'Chicago', 'Illinois', '60618', 395],
	['Sofia Mendes', '+1-305-555-0139', '76 Palmetto Lane', 'Miami', 'Florida', '33133', 380],
	['Ethan Brooks', '+1-615-555-0148', '1509 Fatherland Street', 'Nashville', 'Tennessee', '37206', 352],
	['Mei Lin Chen', '+1-415-555-0112', '634 Noriega Street', 'San Francisco', 'California', '94122', 330],
	['Oliver Grant', '+1-617-555-0195', '22 Marlow Road', 'Boston', 'Massachusetts', '02130', 301],
	['Amara Diallo', '+1-404-555-0167', '890 Ormewood Ave SE', 'Atlanta', 'Georgia', '30316', 288],
	['Lucas Ferreira', '+1-973-555-0181', '143 Ferry Street', 'Newark', 'New Jersey', '07105', 262],
	['Hannah Weiss', '+1-414-555-0103', '3125 N Bremen Street', 'Milwaukee', 'Wisconsin', '53212', 240],
	['Jae-won Park', '+1-213-555-0176', '745 S Ardmore Ave', 'Los Angeles', 'California', '90005', 221],
	['Chloe Bennett', '+1-503-555-0158', '4816 SE Clinton Street', 'Portland', 'Oregon', '97206', 198],
	['Rafael Ortiz', '+1-210-555-0133', '617 Hays Street', 'San Antonio', 'Texas', '78202', 174],
	['Nadia Haddad', '+1-313-555-0119', '5530 Chase Road', 'Dearborn', 'Michigan', '48126', 151],
	['Samuel Whitaker', '+1-804-555-0185', '2914 Grove Ave', 'Richmond', 'Virginia', '23221', 133],
	['Aisha Karimova', '+1-718-555-0126', '1840 Ocean Parkway', 'Brooklyn', 'New York', '11223', 112],
	['Benjamin Cole', '+1-919-555-0144', '308 Pershing Road', 'Raleigh', 'North Carolina', '27608', 96],
	['Ines Moreau', '+1-504-555-0172', '1022 Dauphine Street', 'New Orleans', 'Louisiana', '70116', 81],
	['Tyler Nguyen', '+1-714-555-0198', '9281 Bolsa Ave', 'Westminster', 'California', '92683', 64],
	['Grace Kowalski', '+1-716-555-0107', '55 Clark Street', 'Buffalo', 'New York', '14212', 49],
	['Omar Farouk', '+1-713-555-0162', '7410 Rampart Street', 'Houston', 'Texas', '77081', 37],
	['Isabella Rossi', '+1-401-555-0115', '89 Atwells Ave', 'Providence', 'Rhode Island', '02903', 24],
	['Noah Lindqvist', '+1-218-555-0190', '1213 E Superior Street', 'Duluth', 'Minnesota', '55805', 13],
	['Yuki Tanaka', '+1-808-555-0121', '3045 Kaimuki Ave', 'Honolulu', 'Hawaii', '96816', 6],
	['Leo Anderson', '+1-602-555-0153', '2640 N 7th Ave', 'Phoenix', 'Arizona', '85007', 1],
].map(([name, phone, address, city, region, zipCode, joinedDaysAgo]: any[], index) => ({
	name,
	phone,
	address,
	city,
	region,
	zipCode,
	joinedDaysAgo,
	unverified: index === 23,
}));

export const customerEmail = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`;

/** the photo is the first picture of a product **/
export const seedCategories = [
	{ key: 'phone', categoryName: 'SmartPhone', image: 'iphone-15-pro' },
	{ key: 'laptop', categoryName: 'Computer & Laptop', image: 'macbook-air-m2' },
	{ key: 'accessories', categoryName: 'Computer Accessories', image: 'ergonomic-mouse' },
	{ key: 'headphone', categoryName: 'Headphone', image: 'white-bluetooth-headphones' },
	{ key: 'gaming', categoryName: 'Gaming Console', image: 'ps5-console' },
	{ key: 'electronics', categoryName: 'Electronics Devices', image: 'retro-speaker' },
	{ key: 'camera', categoryName: 'Camera & Photo', image: 'camera-backpack' },
	{ key: 'mobileacc', categoryName: 'Mobile Accessories', image: 'wireless-charging-stand' },
	{ key: 'home', categoryName: 'TV & Home Appliances', image: 'espresso-machine' },
	{ key: 'watch', categoryName: 'Watches & Accessories', image: 'symbol-watch-brown' },
	{ key: 'gps', categoryName: 'GPS & Navigation', image: 'dji-phantom' },
	{ key: 'wearable', categoryName: 'Wearable Technology', image: 'true-wireless-earbuds' },
];

export const featuredBrands = ['Apple', 'Samsung', 'Google', 'Sony', 'Microsoft', 'Amazon Basics'];

/** BLOG: written by the Clicon team, content paragraphs split by an empty line **/
export interface SeedArticle {
	category: BoardArticleCategory;
	title: string;
	summary: string;
	content: string[];
	image: string; // images/article/<image>.jpg
	tags: string[];
	daysAgo: number;
	views: number;
}

export const seedArticles: SeedArticle[] = [
	{
		category: BoardArticleCategory.GUIDES,
		title: 'A desk you like to sit at: five changes that cost less than a new chair',
		summary: 'Screen height, cables, light and one good keyboard. Small things that make eight hours feel shorter.',
		content: [
			'Most desks are not bad, they are just full. Before you buy anything, take everything off, wipe it, and only put back what you touched this week.',
			'Then look at your screen. The top edge should be at eye level, about an arm away. A simple wooden riser does the job and gives the keyboard a place to sleep. If you use two screens, a monitor arm gives you even more room back.',
			'Next, the cables. A docking station or a hub turns five plugs into one. You will notice it every single time you take the laptop to the sofa.',
			'Finally, sit so the window is beside you, not behind you. Your eyes will thank you at four in the afternoon, and so will the people in your video calls.',
		],
		image: 'desk-setup',
		tags: ['Work', 'Monitor', 'Buying Guide'],
		daysAgo: 2,
		views: 412,
	},
	{
		category: BoardArticleCategory.GUIDES,
		title: 'How to choose headphones without reading a single frequency chart',
		summary:
			'Three questions about where, how long and what for lead you to the right pair faster than any spec sheet.',
		content: [
			'Where will you wear them? On a train you want pads that close around the ear. In an office where people talk to you, on-ear headphones let a little of the room in. For running, only something with hooks will stay.',
			'How long at a time? Up to an hour, almost everything is comfortable. For a whole working day, weight matters more than sound. Under 250 grams is a good rule.',
			'What for? Music on the go needs a battery you can forget. Recording and mixing needs a cable, because wireless always adds a small delay.',
			'If two pairs are left after these questions, take the one with the pads you can replace. Pads wear out long before the electronics do.',
		],
		image: 'headphones-desk',
		tags: ['Headphone', 'Buying Guide'],
		daysAgo: 5,
		views: 655,
	},
	{
		category: BoardArticleCategory.REVIEWS,
		title: 'Forty watts and three brass knobs: a month with the retro speaker',
		summary: 'It looks like an antique and plays from your phone. We kept it in the kitchen for four weeks.',
		content: [
			'The first thing people do when they see it is turn a knob. There are three, for volume, treble and bass, and they are the best part: no app, no menu, just your hand.',
			'Sound is warm and surprisingly large for a box this size. Voices and acoustic guitars are its strength. Very deep electronic bass is not, but you would not buy this look for that.',
			'Connecting takes a few seconds over Bluetooth, and a phone can charge from the USB port on top while it plays. An old record player works too, through the 3.5 mm input.',
			'One thing to know before you buy: there is no battery. It needs a socket, so think of it as furniture, not as something for the beach.',
		],
		image: 'retro-speaker-room',
		tags: ['Speaker', 'Review'],
		daysAgo: 9,
		views: 538,
	},
	{
		category: BoardArticleCategory.GAMING,
		title: 'PS5 on day one: the settings we change before the first game',
		summary: 'Performance mode, storage and a quieter night: ten minutes that make the console feel like yours.',
		content: [
			'A new PlayStation 5 works out of the box, but a few settings are worth a visit. Open Settings, then Saved Data and Game/App Settings, and look for Game Presets.',
			'Choose Performance Mode if you like smooth movement, or Resolution Mode if you prefer a sharper picture. Many games follow this choice by themselves.',
			'Under Captures, turn off the automatic trophy videos. They look nice once and then quietly fill the drive. The built in storage holds about eight large games, so think about an M.2 drive early.',
			'Playing late? Lower the light and the speaker of the controller in Accessories. The vibration stays, the family sleeps.',
		],
		image: 'ps5-console',
		tags: ['PlayStation', 'Game', 'Tips'],
		daysAgo: 13,
		views: 921,
	},
	{
		category: BoardArticleCategory.GUIDES,
		title: 'Better coffee at home: what the machine does and what you do',
		summary: 'Fresh beans, the right grind and a little patience matter more than the number of buttons.',
		content: [
			'Good espresso starts with beans that were roasted in the last month and ground a minute ago. That is why a machine with a grinder makes a bigger difference than a more expensive one without.',
			'Start in the middle of the grind settings. If the coffee runs like water, go finer. If it only drips, go coarser. Change one thing at a time and write it down.',
			'For filter coffee, the kettle is the tool. A gooseneck pours slowly and exactly, and you see the coffee rise and settle. Three pours, two and a half minutes, done.',
			'And clean the machine tonight, not on Sunday. Old coffee oil is the taste most people think is the bean.',
		],
		image: 'kitchen-kettle',
		tags: ['Coffee', 'Kitchen', 'Tips'],
		daysAgo: 18,
		views: 367,
	},
	{
		category: BoardArticleCategory.NEWS,
		title: 'Your first drone flight: the rules in plain words',
		summary: 'Registration, height and no fly zones, plus where to practise so nobody has to run.',
		content: [
			'Most countries have simple rules for people who fly for fun. Learn them once and you can enjoy every flight after that. Always check your own country before you take off, because the details differ.',
			'In the United States and in Europe, drones above 250 grams need a registration, and there is a short online test. Keep the drone in sight and stay below 120 metres, or 400 feet.',
			'Airports, stadiums and many parks are no fly zones. A map app for pilots shows them, and most drones warn you too.',
			'For the first hour, pick a large empty field on a calm day. Hover, turn, land. Repeat until it is boring. That is the moment you are ready for the beautiful places.',
		],
		image: 'dji-phantom',
		tags: ['Drone', 'News', 'Camera'],
		daysAgo: 24,
		views: 489,
	},
	{
		category: BoardArticleCategory.REVIEWS,
		title: 'One backpack, ten days, all the lenses',
		summary: 'We carried the navy camera backpack through rain, trains and one very small plane.',
		content: [
			'Camera bags are either comfortable or practical, rarely both. This one opens at the back, so it lies on its front in the mud while the side that touches you stays clean.',
			'Inside there was room for two cameras, four lenses, a laptop and a jacket. The dividers move, which takes a quarter of an hour once and then never again.',
			'The hip belt is what makes the difference after the second hour. It takes the weight off your shoulders, and you stop counting the kilometres.',
			'It is not a small bag. On the smallest plane it went under the seat only after we took the tripod off. For city days we would take the shoulder bag instead.',
		],
		image: 'camera-backpack-open',
		tags: ['Camera', 'Bag', 'Travel', 'Review'],
		daysAgo: 31,
		views: 274,
	},
	{
		category: BoardArticleCategory.DEALS,
		title: 'Coupons at Clicon: which one saves you more',
		summary: 'Ten percent or fifty dollars? A short table for your head, and how points come on top.',
		content: [
			'There are two coupons for everyone. CLICON10 takes 10 percent off orders over $100. SAVE50 takes $50 off orders over $500.',
			'So up to $500 there is nothing to think about: CLICON10. Exactly at $500 both save the same. Above that, ten percent is worth more, and it keeps growing with your cart.',
			'New here? WELCOME5 takes 5 percent off, without a minimum. It is meant for a small first order.',
			'Every dollar you spend also earns a point, and 100 points are worth a dollar on a later order. You find your points in your account, under the overview.',
		],
		image: 'phone-charging-desk',
		tags: ['Deals', 'Coupon'],
		daysAgo: 38,
		views: 803,
	},
	{
		category: BoardArticleCategory.GAMING,
		title: 'A quiet corner for loud games',
		summary: 'Keyboard, mouse, headset: how to build a small gaming place that does not take over the room.',
		content: [
			'You do not need a second desk. You need things that disappear. A headset on a stand, a mouse that fits in a drawer and a keyboard that slides under the screen are enough.',
			'Mechanical keys are wonderful and loud. If someone sleeps next door, put a soft mat under the keyboard. It takes away more noise than you would think.',
			'Set the light of keyboard and mouse to one colour and turn it down to a third. It looks calmer, and you still find every key in the dark.',
			'And hang the headset up. Pads that lie on a desk pick up dust, pads on a stand last a year longer.',
		],
		image: 'gaming-headset-stand',
		tags: ['Game', 'Keyboard', 'Setup'],
		daysAgo: 45,
		views: 331,
	},
];

export const seedArticleComments: string[] = [
	'This saved me an evening of reading. Thank you!',
	'I changed two of these things yesterday and it really makes a difference.',
	'Could you do the same for small flats? I only have a corner.',
	'Clear and honest. The part about what it can not do was the most useful one.',
	'I did not know that. Trying it tonight.',
	'Good read. Waiting for the next one.',
	'We have the same one at home and I agree with every word.',
];
