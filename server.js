const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3001;

// Lenskart locations as distance reference points
const LENSKART_LOCATIONS = {
  wakad: { lat: 18.5990945, lng: 73.7730904, name: "Lenskart Wakad" },
  baner: { lat: 18.5600913, lng: 73.7884479, name: "Lenskart Baner" },
  aundh: { lat: 18.5579, lng: 73.8079, name: "Lenskart Aundh" },
  pashan: { lat: 18.5452, lng: 73.7795, name: "Lenskart Pashan" }
};

// Haversine distance in meters
function getDistance(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180) * Math.cos(lat2*Math.PI/180) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// Headers to mimic browser
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Connection': 'keep-alive',
};

// ── 99acres scraper ──
async function scrape99acres(zone) {
  const zoneMap = {
    wakad: 'Wakad-locality--4779',
    baner: 'Baner-locality--3683',
    aundh: 'Aundh-locality--3597',
    pashan: 'Pashan-locality--4263'
  };
  const listings = [];
  try {
    const url = `https://www.99acres.com/shop-in-${zoneMap[zone]}-ffid?search_type=locality&res_per_page=25&preference=S&transaction_type=R`;
    const res = await axios.get(url, { headers: HEADERS, timeout: 10000 });
    const $ = cheerio.load(res.data);

    $('[data-label="srp-tuple"]').each((i, el) => {
      const title = $(el).find('[class*="title"]').first().text().trim();
      const price = $(el).find('[class*="price"]').first().text().trim();
      const area = $(el).find('[class*="area"], [class*="carpet"]').first().text().trim();
      const address = $(el).find('[class*="locality"], [class*="address"]').first().text().trim();
      const link = 'https://www.99acres.com' + ($(el).find('a').first().attr('href') || '');
      const floor = $(el).find('[class*="floor"]').first().text().trim();

      if (title || address) {
        listings.push({
          id: `99acres-${zone}-${i}`,
          source: '99acres',
          title: title || 'Commercial Shop',
          price: price,
          area: area,
          address: address || zone,
          floor: floor,
          zone,
          link,
          lat: null,
          lng: null
        });
      }
    });
  } catch(e) {
    console.log(`99acres ${zone} error:`, e.message);
  }
  return listings;
}

// ── MagicBricks scraper ──
async function scrapeMagicBricks(zone) {
  const zoneMap = {
    wakad: 'Wakad',
    baner: 'Baner',
    aundh: 'Aundh',
    pashan: 'Pashan'
  };
  const listings = [];
  try {
    const url = `https://www.magicbricks.com/property-for-rent/commercial-shops-in-${zoneMap[zone]}-Pune?proptype=Shops-and-Retail-Space&cityName=Pune`;
    const res = await axios.get(url, { headers: HEADERS, timeout: 10000 });
    const $ = cheerio.load(res.data);

    $('[class*="mb-srp__card"]').each((i, el) => {
      const title = $(el).find('[class*="mb-srp__card--title"]').text().trim();
      const price = $(el).find('[class*="mb-srp__card__price"]').text().trim();
      const area = $(el).find('[class*="mb-srp__card__summary--value"]').first().text().trim();
      const address = $(el).find('[class*="mb-srp__card__addr"]').text().trim();
      const link = 'https://www.magicbricks.com' + ($(el).find('a').first().attr('href') || '');

      if (title || address) {
        listings.push({
          id: `mb-${zone}-${i}`,
          source: 'MagicBricks',
          title: title || 'Commercial Shop',
          price,
          area,
          address: address || zone,
          floor: '',
          zone,
          link,
          lat: null,
          lng: null
        });
      }
    });
  } catch(e) {
    console.log(`MagicBricks ${zone} error:`, e.message);
  }
  return listings;
}

// ── Housing.com scraper ──
async function scrapeHousing(zone) {
  const listings = [];
  try {
    const url = `https://housing.com/in/rent/shops/pune/${zone}`;
    const res = await axios.get(url, { headers: HEADERS, timeout: 10000 });
    const $ = cheerio.load(res.data);

    $('[class*="css-"][class*="card"], [data-test*="listing-card"]').each((i, el) => {
      const title = $(el).find('h2, h3, [class*="title"]').first().text().trim();
      const price = $(el).find('[class*="price"], [class*="amount"]').first().text().trim();
      const area = $(el).find('[class*="area"], [class*="size"]').first().text().trim();
      const address = $(el).find('[class*="address"], [class*="locality"]').first().text().trim();
      const link = $(el).find('a').first().attr('href') || '';

      if (price || address) {
        listings.push({
          id: `housing-${zone}-${i}`,
          source: 'Housing.com',
          title: title || 'Commercial Shop',
          price,
          area,
          address: address || zone,
          floor: '',
          zone,
          link: link.startsWith('http') ? link : `https://housing.com${link}`,
          lat: null,
          lng: null
        });
      }
    });
  } catch(e) {
    console.log(`Housing ${zone} error:`, e.message);
  }
  return listings;
}

// ── NoBroker scraper ──
async function scrapeNoBroker(zone) {
  const listings = [];
  try {
    const url = `https://www.nobroker.in/property/rent/shop-showroom-in-Pune/${zone}?radius=3&bhkType=&priceRange=&propertyAge=`;
    const res = await axios.get(url, { headers: HEADERS, timeout: 10000 });
    const $ = cheerio.load(res.data);

    $('[class*="Card"], [class*="card"], [id*="property"]').each((i, el) => {
      const title = $(el).find('[class*="title"], h2, h3').first().text().trim();
      const price = $(el).find('[class*="price"], [class*="rent"]').first().text().trim();
      const area = $(el).find('[class*="area"], [class*="sqft"]').first().text().trim();
      const address = $(el).find('[class*="address"], [class*="locality"]').first().text().trim();
      const link = $(el).find('a').first().attr('href') || '';

      if (price || address) {
        listings.push({
          id: `nb-${zone}-${i}`,
          source: 'NoBroker',
          title: title || 'Commercial Shop',
          price,
          area,
          address: address || zone,
          floor: '',
          zone,
          link: link.startsWith('http') ? link : `https://www.nobroker.in${link}`,
          lat: null,
          lng: null
        });
      }
    });
  } catch(e) {
    console.log(`NoBroker ${zone} error:`, e.message);
  }
  return listings;
}

// ── Parse rent to number ──
function parseRent(priceStr) {
  if (!priceStr) return null;
  const cleaned = priceStr.replace(/[₹,\s]/g, '').toLowerCase();
  const match = cleaned.match(/([\d.]+)\s*(l|lac|lakh|k)?/);
  if (!match) return null;
  let val = parseFloat(match[1]);
  if (match[2] === 'l' || match[2] === 'lac' || match[2] === 'lakh') val *= 100000;
  if (match[2] === 'k') val *= 1000;
  return val;
}

// ── Parse area to sqft ──
function parseArea(areaStr) {
  if (!areaStr) return null;
  const match = areaStr.replace(/,/g,'').match(/([\d.]+)/);
  return match ? parseFloat(match[1]) : null;
}

// ── Geocode address using Nominatim (free, no key needed) ──
async function geocodeAddress(address, zone) {
  try {
    const query = `${address}, ${zone}, Pune, Maharashtra, India`;
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`;
    const res = await axios.get(url, {
      headers: { 'User-Agent': 'OHL-OCC-Finder/1.0' },
      timeout: 5000
    });
    if (res.data && res.data[0]) {
      return { lat: parseFloat(res.data[0].lat), lng: parseFloat(res.data[0].lon) };
    }
  } catch(e) {}
  return null;
}

// ── Main scrape endpoint ──
app.get('/api/listings', async (req, res) => {
  const zones = ['wakad', 'baner', 'aundh', 'pashan'];
  const { minRent = 20000, maxRent = 100000, minArea = 120, maxArea = 300, maxDistance = 1000 } = req.query;

  console.log('Scraping all zones...');

  // Scrape all portals in parallel
  const allScrapers = zones.flatMap(zone => [
    scrape99acres(zone),
    scrapeMagicBricks(zone),
    scrapeHousing(zone),
    scrapeNoBroker(zone)
  ]);

  const results = await Promise.allSettled(allScrapers);
  let allListings = results
    .filter(r => r.status === 'fulfilled')
    .flatMap(r => r.value);

  console.log(`Total raw listings: ${allListings.length}`);

  // Geocode listings that have addresses (limit to avoid rate limiting)
  const geocodePromises = allListings.slice(0, 40).map(async (listing) => {
    if (listing.address && listing.address.length > 5) {
      const coords = await geocodeAddress(listing.address, listing.zone);
      if (coords) {
        listing.lat = coords.lat;
        listing.lng = coords.lng;
        // Calculate distance from nearest Lenskart
        const lenskart = LENSKART_LOCATIONS[listing.zone];
        if (lenskart) {
          listing.distanceFromLenskart = Math.round(getDistance(coords.lat, coords.lng, lenskart.lat, lenskart.lng));
          listing.nearestLenskart = lenskart.name;
        }
      }
    }
    return listing;
  });

  allListings = await Promise.all(geocodePromises);

  // Apply filters
  let filtered = allListings.filter(l => {
    const rent = parseRent(l.price);
    const area = parseArea(l.area);
    const dist = l.distanceFromLenskart;

    const rentOk = !rent || (rent >= parseFloat(minRent) && rent <= parseFloat(maxRent));
    const areaOk = !area || (area >= parseFloat(minArea) && area <= parseFloat(maxArea));
    const distOk = !dist || dist <= parseFloat(maxDistance);

    return rentOk && areaOk && distOk;
  });

  // Deduplicate by similar address
  const seen = new Set();
  filtered = filtered.filter(l => {
    const key = `${l.address.slice(0,20)}-${l.price}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  res.json({
    total: filtered.length,
    rawTotal: allListings.length,
    listings: filtered,
    scrapedAt: new Date().toISOString()
  });
});

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.listen(PORT, () => console.log(`OCC Finder backend running on port ${PORT}`));
