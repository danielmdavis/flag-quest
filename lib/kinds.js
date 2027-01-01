// The kind of place or group each flag stands for, shown on its card.
const { flagById } = require("./catalog");

// Flags VEXIL has, by its category, unless they're listed by name below.
const BY_CATEGORY = {
  "Sovereign states": "Country",
  "States with limited recognition": "Country",
  "U.S. states": "U.S. state",
  "North American municipalities": "City",
  "European municipalities": "City",
  "Dependent territories": "Dependent territory",
  "Former unrecognized states": "Former country",
  "Proto-American Variants": "Historical U.S. flag",
};

const BY_NAME = Object.fromEntries(Object.entries({
  "Amerindian tribe": ["Blackfeet Nation", "Chippewa Cree of Rocky Boy's Reservation", "Crow Tribe", "Flathead Nation",
    "Fort Belknap Indian Community", "Fort Peck Tribes", "Northern Cheyenne",
    "Sault Ste. Marie Tribe of Chippewa Indians"],
  "Art project": ["Ant Revolution"],
  "Burning Man camp": ["Argonauts", "Bao Chicka Wow Wow", "Black Rock Bandits", "Black Rock Oasis",
    "Burner Buddies", "KAOS", "Toxic Disco Clam", "Unknown (Hellenic camp)", "The New Barbarians"],
  "City": ["Aurora, CO", "Birgu", "Buffalo, New York (Sabres)", "Dover, New Hampshire", "Reno", "Somerville, Massachusetts"],
  "Civil society organization": ["Cristeros", "Human Rights Campaign", "Knights of Columbus", "Peaceful Valley Donkey Rescue",
    "Wong Family Association"],
  "Company": ["Gozo Channel Company"],
  "Country": ["France (Gallic Rooster)", "Iran (Monarchist)", "Malaysia (Civil Ensign)", "Malta (Civil Ensign)", "Ukraine (Trident)"],
  "County": ["County Cork", "County Down", "County Tyrone"],
  "Ethnic community": ["African American Flag", "Amazigh", "Mapuche"],
  "Federal agency": ["U.S. Customs"],
  "Federal department": ["Department of Homeland Security"],
  "Federal office": ["White House"],
  "Fictional organization": ["Straw Hat Pirates"],
  "Former country": ["Austria-Hungary", "Kingdom of Italy"],
  "Former dependent territory": ["Malta (colonial Red Ensign)"],
  "Gender and sexual identity": ["Bisexual pride", "Canada pride", "Demisexual pride", "Gay men's pride", "Jewish pride",
    "Lesbian pride (Sunset)", "Maine pride", "Maine pride (1901)", "Mexico pride", "New England pride", "Nonbinary pride",
    "Pansexual pride", "Philadelphia pride", "Polyamory", "Pride Gadsden"],
  "Government agency": ["Malta Civil Defence Corps"],
  "Government office": ["Governor of Malta"],
  "Historical U.S. flag": ["Bunker Hill"],
  "Holiday": ["Juneteenth"],
  "International organization": ["European Union"],
  "Labor union": ["International Brotherhood of Electrical Workers"],
  "Military branch": ["Austro-Hungarian Navy", "Royal Navy", "United States Marine Corps", "United States Navy", "United States Space Force"],
  "NECTR camp": ["Unknown (egg-themed NECTR camp)"],
  "Pirate flag": ["Jolly Roger", "Jolly Roger (skeleton arm)"],
  "Home planet": ["Earth"],
  "Political movement": ["Estelada", "Intergalactic Revolution", "Peace (English)", "Peace (Italian)"],
  "Region": ["Azores", "Basque Country", "Cascadia", "Corsica", "England", "New England", "Scania", "Scotland"],
  "Religious institution": ["Episcopal Church"],
  "Religious identity": ["Moshiach", "United States (Satanic)"],
  "Sports team": ["Texas Longhorns"],
  "U.S. flag variant": ["United States ('76)", "United States (250th)"],
  "Unknown": ["Unknown (Order of Malta and Guyana mashup)", "Unknown (purple with a lotus)"],
}).flatMap(([kind, names]) => names.map((name) => [name, kind])));

// → the kind, or "" for a flag that still needs one
const kindOf = ({ name, vexilId }) => BY_NAME[name] || BY_CATEGORY[flagById(vexilId)?.category] || "";

module.exports = { kindOf, named: Object.keys(BY_NAME) };
