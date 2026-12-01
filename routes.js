function normalizeCityName(value) {
  return value.trim().toLocaleLowerCase("tr-TR");
}

export function readSharedRoute(href, destinations) {
  const url = new URL(href);
  const cities = url.searchParams.getAll("city");
  if (!cities.length) return null;

  const days = url.searchParams.getAll("days");
  const seen = new Set();
  const route = [];

  cities.forEach((city, index) => {
    const destination = destinations.find((item) => normalizeCityName(item.city) === normalizeCityName(city));
    const stay = Number(days[index] || 1);
    if (!destination || !Number.isInteger(stay) || stay < 1 || stay > 30 || seen.has(destination.city)) return;
    seen.add(destination.city);
    route.push({ city: destination.city, days: stay });
  });

  return route.length ? route : null;
}

export function createSharedRouteUrl(href, route) {
  const url = new URL(href);
  url.searchParams.delete("city");
  url.searchParams.delete("days");
  route.forEach(({ city, days }) => {
    url.searchParams.append("city", city);
    url.searchParams.append("days", String(days));
  });
  url.hash = "";
  return url.href;
}
