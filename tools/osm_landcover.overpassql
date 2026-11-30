[out:json][timeout:120];
(
  way["natural"~"wood|water|wetland|scrub|grassland"](45.515,-122.95,45.635,-122.70);
  relation["natural"~"wood|water|wetland"](45.515,-122.95,45.635,-122.70);
  way["landuse"~"forest|residential|industrial|commercial|retail|farmland|meadow|grass|railway|quarry|cemetery|orchard|farmyard"](45.515,-122.95,45.635,-122.70);
  relation["landuse"~"forest|residential|industrial|commercial|farmland|meadow|grass"](45.515,-122.95,45.635,-122.70);
  way["waterway"="riverbank"](45.515,-122.95,45.635,-122.70);
  relation["leisure"="park"]["name"="Forest Park"](45.515,-122.95,45.635,-122.70);
  way["leisure"="park"]["name"="Forest Park"](45.515,-122.95,45.635,-122.70);
  way["highway"~"motorway|trunk|primary|secondary|tertiary"](45.515,-122.95,45.635,-122.70);
  relation["route"="hiking"]["name"~"Wildwood"](45.515,-122.95,45.635,-122.70);
);
out geom;
