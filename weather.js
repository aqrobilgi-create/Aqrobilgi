// Hava: MET Norway Locationforecast (CC BY 4.0)
// Yerə ən yaxın tanış rayon mərkəzi (yalnız adlandırmaq üçün, 25 km daxilində)
function nearPlace(lat, lon, list) {
  let best = null;
  for (const [name, a, b] of list) { const km = Math.hypot((lat - a) * 111, (lon - b) * 111 * Math.cos(lat * Math.PI / 180)); if (!best || km < best[1]) best = [name, km]; }
  return best && best[1] <= 25 ? best[0] : '';
}
// Hazırkı saat üçün model dəyəri və yaxın saatların yağıntısı
function nowWeather(series, now) {
  const at = series.filter(x => Date.parse(x.time) <= now + 1800000).pop() || series[0];
  if (!at || Math.abs(Date.parse(at.time) - now) > 3 * 3600000) return null;
  const d = at.data.instant.details, next = at.data.next_1_hours || at.data.next_6_hours;
  return { temp: d.air_temperature, wind: d.wind_speed, humidity: d.relative_humidity, code: (next && next.summary && next.summary.symbol_code) || '' };
}
const PLACES = [['Xaçmaz',41.46,48.81],['Şabran',41.22,49.0],['Bakı',40.41,49.87],['Gəncə',40.68,46.36],['Quba',41.36,48.51],['Şamaxı',40.63,48.64],['Lənkəran',38.75,48.85],['Şəki',41.19,47.17],['Sabirabad',40.01,48.48],['Göyçay',40.65,47.74],['Zaqatala',41.63,46.64],['Naxçıvan',39.21,45.41]];
function parseCoords(text) {
  const m = String(text || '').trim().match(/^(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = +m[1], lon = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}
// Saatlıq sıranı yerli günlərə toplayır; yağıntı dövrləri iki dəfə sayılmır
function dailyForecast(series) {
  const days = new Map(); let covered = 0;
  for (const item of series) {
    const t = new Date(item.time), d = item.data.instant.details;
    const key = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    if (!days.has(key)) days.set(key, { date: key, min: Infinity, max: -Infinity, rain: 0, wind: 0, humid: 0, points: 0, thunder: false, code: '' });
    const day = days.get(key);
    day.min = Math.min(day.min, d.air_temperature); day.max = Math.max(day.max, d.air_temperature);
    day.wind = Math.max(day.wind, d.wind_speed || 0); day.points++;
    if (d.relative_humidity >= 85 && d.air_temperature >= 10 && d.air_temperature <= 27) day.humid++;
    const hours = item.data.next_1_hours ? 1 : item.data.next_6_hours ? 6 : 0;
    const next = item.data.next_1_hours || item.data.next_6_hours;
    if (next) {
      const code = (next.summary && next.summary.symbol_code) || '';
      if (code.includes('thunder')) day.thunder = true;
      if (!day.code || t.getHours() <= 14) day.code = code;
      if (t.getTime() >= covered) { day.rain += (next.details && next.details.precipitation_amount) || 0; covered = t.getTime() + hours * 3600000; }
    }
  }
  return [...days.values()];
}
function dayWarnings(d) {
  const w = [];
  if (d.min <= 0) w.push('Şaxta ehtimalı');
  else if (d.min <= 3) w.push('Aşağı temperatur: çökəkliklərdə şaxta riski ola bilər');
  if (d.max >= 35) w.push('İsti stresi riski');
  if (d.wind >= 10) w.push('Güclü külək');
  if (d.rain >= 15) w.push('Çox yağıntı');
  if (d.thunder) w.push('Göy gurultusu ehtimalı');
  if (d.humid >= 6) w.push('İsti və rütubətli dövr: göbələk xəstəlikləri üçün bitkiləri yoxlayın');
  return w;
}
function weatherIcon(code) {
  return code.includes('thunder') ? '⛈️' : code.includes('snow') || code.includes('sleet') ? '🌨️' : code.includes('rain') ? '🌧️' : code.includes('fog') ? '🌫️' : code.startsWith('partlycloudy') || code.startsWith('fair') ? '⛅' : code.startsWith('clearsky') ? '☀️' : '☁️';
}
if (typeof module !== 'undefined') module.exports = { parseCoords, dailyForecast, dayWarnings, weatherIcon, nearPlace, nowWeather };
