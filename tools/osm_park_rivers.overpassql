[out:json][timeout:120];
(
  nwr["name"="Forest Park"]["leisure"](45.515,-122.95,45.635,-122.70);
  nwr["name"="Forest Park"]["boundary"](45.515,-122.95,45.635,-122.70);
  relation["natural"="water"]["water"="river"](45.515,-122.95,45.635,-122.70);
  relation["waterway"="riverbank"](45.515,-122.95,45.635,-122.70);
  way["natural"="water"]["water"="river"](45.515,-122.95,45.635,-122.70);
);
out geom;
