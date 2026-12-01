/**
 * Daily Business Ideas — a built-in bank of Pakistan-friendly ideas.
 *
 * No server, no AI, no cost: every day the app picks 12 ideas by itself
 * using the date as the seed (same day = same list, next day = new
 * list). Mix of small businesses and online earning skills.
 * All wording is simple English.
 */

export type IdeaType = 'Business' | 'Online Earning'
export type IdeaCost = 'Low' | 'Medium'

export interface Idea {
  title: string
  line: string
  cost: IdeaCost
  type: IdeaType
}

export const IDEA_BANK: Idea[] = [
  // ---- Small businesses (Pakistan) ----
  { title: 'Chai Dhaba', line: 'Small tea stall near a busy road or market. Tea sells all day.', cost: 'Low', type: 'Business' },
  { title: 'Mobile Accessories', line: 'Covers, chargers and handsfree in a small shop or cart.', cost: 'Low', type: 'Business' },
  { title: 'Online Clothing Store', line: 'Sell suits and shirts on WhatsApp and Instagram from home.', cost: 'Low', type: 'Business' },
  { title: 'Tiffin Service', line: 'Home-cooked lunch boxes for office and shop workers.', cost: 'Low', type: 'Business' },
  { title: 'Fresh Juice Corner', line: 'Seasonal fruit juice near a school, hospital or market.', cost: 'Low', type: 'Business' },
  { title: 'Bakery Items at Home', line: 'Cakes and biscuits made at home, sold on order.', cost: 'Low', type: 'Business' },
  { title: 'Photocopy and Printing', line: 'Photocopy, print and photo work near a college or court.', cost: 'Medium', type: 'Business' },
  { title: 'Mobile Repair', line: 'Screen, battery and software repair. Learn it in a few months.', cost: 'Medium', type: 'Business' },
  { title: 'Cosmetics and Beauty Items', line: 'Makeup and skin care items for women, shop or home selling.', cost: 'Medium', type: 'Business' },
  { title: 'Kirana Home Delivery', line: 'Take grocery orders on WhatsApp and deliver in your area.', cost: 'Low', type: 'Business' },
  { title: 'Dahi and Milk Point', line: 'Fresh milk, dahi and lassi from a trusted village supplier.', cost: 'Low', type: 'Business' },
  { title: 'BBQ and Fast Food Cart', line: 'Burgers, fries and tikka in the evening near a main road.', cost: 'Medium', type: 'Business' },
  { title: 'Tailoring for Ladies', line: 'Stitching suits at home. Good tailors always have work.', cost: 'Low', type: 'Business' },
  { title: 'Embroidery and Handwork', line: 'Sell hand-made embroidery work to boutiques and online.', cost: 'Low', type: 'Business' },
  { title: 'School Bags and Shoes', line: 'Bags, shoes and uniforms sell fast at school season start.', cost: 'Medium', type: 'Business' },
  { title: 'Used Mobile Buying and Selling', line: 'Buy used phones, clean them, sell with a small profit.', cost: 'Medium', type: 'Business' },
  { title: 'Seeds and Fertilizer Shop', line: 'Farmers always need seeds and fertilizer in season.', cost: 'Medium', type: 'Business' },
  { title: 'Poultry Eggs Selling', line: 'Buy eggs in bulk from farms, sell to shops and homes.', cost: 'Low', type: 'Business' },
  { title: 'Water Filter Plant', line: 'Clean drinking water bottles for homes and shops nearby.', cost: 'Medium', type: 'Business' },
  { title: 'Gift and Decoration Items', line: 'Birthday and wedding decoration items sell all year.', cost: 'Low', type: 'Business' },
  { title: 'Car and Bike Wash', line: 'A wash point near a petrol pump or main road.', cost: 'Medium', type: 'Business' },
  { title: 'Electrician Work', line: 'Home wiring, fans and UPS work. Skill brings daily income.', cost: 'Low', type: 'Business' },
  { title: 'Plumbing Work', line: 'Pipe and tap repair is needed in every home and shop.', cost: 'Low', type: 'Business' },
  { title: 'Solar Panel Fitting', line: 'Fit solar panels and inverters for homes and shops.', cost: 'Medium', type: 'Business' },
  { title: 'Catering for Small Events', line: 'Cooking for birthdays, milad and small functions.', cost: 'Medium', type: 'Business' },
  { title: 'Vegetable Cart', line: 'Buy early from the mandi, sell in streets and mohallas.', cost: 'Low', type: 'Business' },
  { title: 'Fruit Chaat and Salad', line: 'Fresh fruit chaat near offices, schools and hospitals.', cost: 'Low', type: 'Business' },
  { title: 'Ice Cream and Kulfa', line: 'Kulfa and ice cream sell fast in summer evenings.', cost: 'Low', type: 'Business' },
  { title: 'Stationery for Students', line: 'Copies, pens and school items near schools and academies.', cost: 'Low', type: 'Business' },
  { title: 'Ladies Bags and Jewellery', line: 'Fancy bags and artificial jewellery, shop or online.', cost: 'Medium', type: 'Business' },
  { title: 'Dry Fruits Selling', line: 'Badam, kishmish and dates — pack small, sell online too.', cost: 'Medium', type: 'Business' },
  { title: 'Honey Selling', line: 'Pure honey from trusted beekeepers, sold in jars.', cost: 'Low', type: 'Business' },
  { title: 'Home Tuition Centre', line: 'Teach school children at home in the evening.', cost: 'Low', type: 'Business' },
  { title: 'Computer and Typing Shop', line: 'CV making, forms and printing near offices and colleges.', cost: 'Medium', type: 'Business' },
  { title: 'Rent a Rickshaw or Bike', line: 'Give your bike or rickshaw on daily rent for steady income.', cost: 'Medium', type: 'Business' },
  // ---- Online earning skills ----
  { title: 'Freelancing on Fiverr', line: 'Sell one skill online — writing, design or data entry.', cost: 'Low', type: 'Online Earning' },
  { title: 'Video Editing', line: 'Edit reels and YouTube videos for shops and creators.', cost: 'Low', type: 'Online Earning' },
  { title: 'Graphic Design', line: 'Make posters, logos and social media posts with Canva.', cost: 'Low', type: 'Online Earning' },
  { title: 'Online Teaching', line: 'Teach Quran, maths or English to students on Zoom.', cost: 'Low', type: 'Online Earning' },
  { title: 'YouTube Channel', line: 'Make simple videos — cooking, village life or skills.', cost: 'Low', type: 'Online Earning' },
  { title: 'TikTok Shop Selling', line: 'Show products in short videos and take orders daily.', cost: 'Low', type: 'Online Earning' },
  { title: 'Social Media Management', line: 'Run Facebook and Instagram pages for local shops.', cost: 'Low', type: 'Online Earning' },
  { title: 'Content Writing', line: 'Write articles and product text for websites and blogs.', cost: 'Low', type: 'Online Earning' },
  { title: 'Data Entry Work', line: 'Simple typing and Excel work for online clients.', cost: 'Low', type: 'Online Earning' },
  { title: 'Web Design', line: 'Make simple websites for shops and businesses.', cost: 'Medium', type: 'Online Earning' },
  { title: 'Mobile App Testing', line: 'Test new apps and websites, report problems, get paid.', cost: 'Low', type: 'Online Earning' },
  { title: 'Voice Over Work', line: 'Record Urdu or English voice for videos and ads.', cost: 'Low', type: 'Online Earning' },
  { title: 'Thumbnail Design', line: 'Make eye-catching thumbnails for YouTube creators.', cost: 'Low', type: 'Online Earning' },
  { title: 'Online Quran Teaching', line: 'Teach Quran online to children in Pakistan and abroad.', cost: 'Low', type: 'Online Earning' },
  { title: 'Resume and CV Making', line: 'Make neat CVs for job seekers, online and in your area.', cost: 'Low', type: 'Online Earning' },
  { title: 'Photo Editing', line: 'Edit product and wedding photos for online clients.', cost: 'Low', type: 'Online Earning' },
  { title: 'Translation Work', line: 'Translate Urdu to English and English to Urdu online.', cost: 'Low', type: 'Online Earning' },
  { title: 'Virtual Assistant', line: 'Help online business owners with email and daily tasks.', cost: 'Low', type: 'Online Earning' },
  { title: 'Amazon Virtual Assistant', line: 'Manage product listings and orders for Amazon sellers.', cost: 'Medium', type: 'Online Earning' },
  { title: 'Dropshipping Store', line: 'Sell online without keeping stock — supplier ships direct.', cost: 'Medium', type: 'Online Earning' },
  { title: 'Print on Demand', line: 'Your designs on shirts and mugs, printed only on order.', cost: 'Low', type: 'Online Earning' },
  { title: 'Podcast Editing', line: 'Clean and edit audio talks for podcast makers.', cost: 'Low', type: 'Online Earning' },
  { title: 'Excel and Accounts Work', line: 'Keep online accounts and sheets for small businesses.', cost: 'Low', type: 'Online Earning' },
  { title: 'SEO Writing', line: 'Write Google-friendly articles that bring visitors.', cost: 'Low', type: 'Online Earning' },
  { title: 'Animation Videos', line: 'Make short whiteboard and cartoon videos for clients.', cost: 'Medium', type: 'Online Earning' },
  { title: 'Online Store on Daraz', line: 'Open a Daraz shop and sell products across Pakistan.', cost: 'Medium', type: 'Online Earning' },
  { title: 'Facebook Page Earning', line: 'Grow a page with daily videos and earn from ads.', cost: 'Low', type: 'Online Earning' },
  { title: 'Transcription Work', line: 'Listen to audio and type it in Urdu or English.', cost: 'Low', type: 'Online Earning' },
  { title: 'Logo Design', line: 'Design simple, clean logos for new businesses.', cost: 'Low', type: 'Online Earning' },
  { title: 'Online Computer Courses', line: 'Teach MS Word, Excel and typing to students online.', cost: 'Low', type: 'Online Earning' },
]

/** Small deterministic hash of a string (stable across devices). */
function hashSeed(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Deterministic pseudo-random generator (mulberry32). */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled<T>(list: T[], rand: () => number): T[] {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/**
 * Today's 12 ideas: 6 business + 6 online earning, picked by the date
 * seed. Same day = same list on every phone; next day = new list.
 */
export function ideasForDate(dateISO: string): Idea[] {
  const rand = seededRandom(hashSeed(`asaan-hisab-ideas-${dateISO}`))
  const business = shuffled(IDEA_BANK.filter((i) => i.type === 'Business'), rand)
  const online = shuffled(IDEA_BANK.filter((i) => i.type === 'Online Earning'), rand)
  const picked = [...business.slice(0, 6), ...online.slice(0, 6)]
  return shuffled(picked, rand)
}
