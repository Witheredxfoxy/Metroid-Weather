package com.blake.metroidweather;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Next-hour rain from NOAA's radar mosaic: two small radar images about 10 minutes apart around the
 * location, the motion between them, and the echoes carried forward to the location in 5-minute steps.
 */
final class Nowcast {
    static final String RADT = "https://mapservices.weather.noaa.gov/eventdriven/rest/services/radar/radar_base_reflectivity_time/ImageServer/";
    static final int N = 80;          // 80 x 80 pixels
    static final double HALF = 40;    // miles from the center to the edge: about 1 mile per pixel
    static final String[] WORDS = {"No rain", "Light", "Moderate", "Heavy", "Intense"};

    private Nowcast() {
    }

    /** Network: background threads only. */
    static JSONObject run(double lat, double lon) throws Exception {
        double dLat = HALF / 69.1, dLon = HALF / (69.1 * Math.cos(Math.toRadians(lat)));
        String bbox = String.format(Locale.US, "%.4f,%.4f,%.4f,%.4f", lon - dLon, lat - dLat, lon + dLon, lat + dLat);
        String q = RADT + "query?where=1%3D1&geometry=" + URLEncoder.encode(bbox, "UTF-8")
                + "&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=idp_validtime&returnGeometry=false&orderByFields=idp_validtime%20DESC&f=json";
        Http.Result r = Http.get(q, 10_000, 20_000);
        if (r.code != 200) throw new Exception("radar times HTTP " + r.code);
        JSONArray fs = new JSONObject(r.body).optJSONArray("features");
        List<Long> ts = new ArrayList<>();
        for (int i = 0; fs != null && i < fs.length(); i++) {
            long t = fs.getJSONObject(i).getJSONObject("attributes").optLong("idp_validtime", 0);
            if (t > 0 && !ts.contains(t)) ts.add(t);
        }
        if (ts.size() < 2) throw new Exception("not enough radar frames");
        ts.sort((a, b) -> Long.compare(b, a));
        long t0 = ts.get(0), t1 = 0;
        for (long t : ts) {
            long d = t0 - t;
            if (d >= 6 * 60_000L && d <= 16 * 60_000L && (t1 == 0 || Math.abs(d - 600_000L) < Math.abs(t0 - t1 - 600_000L))) t1 = t;
        }
        if (t1 == 0) for (long t : ts) if (t0 - t >= 4 * 60_000L) { t1 = t; break; }
        if (t1 == 0) throw new Exception("radar frames too close together");
        int[] now = levels(frame(bbox, t0)), old = levels(frame(bbox, t1));
        return analyze(old, now, (t0 - t1) / 60_000.0, t0);
    }

    static byte[] frame(String bbox, long t) throws Exception {
        String u = RADT + "exportImage?bbox=" + bbox + "&bboxSR=4326&imageSR=4326&size=" + N + "," + N
                + "&format=png32&interpolation=RSP_NearestNeighbor&time=" + t + "&f=image";
        byte[] b = Http.bytes(u, 10_000, 20_000);
        if (b == null) throw new Exception("radar image unavailable");
        return b;
    }

    static int[] levels(byte[] png) throws Exception {
        Bitmap bm = BitmapFactory.decodeByteArray(png, 0, png.length);
        if (bm == null) throw new Exception("radar image unreadable");
        int[] out = new int[N * N];
        int w = Math.min(N, bm.getWidth()), h = Math.min(N, bm.getHeight());
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) out[y * N + x] = level(bm.getPixel(x, y));
        return out;
    }

    /**
     * NOAA's radar colors to a rough intensity: 0 none or very light, 1 light (blue to bright green),
     * 2 moderate (dark green, yellow), 3 heavy (orange, red), 4 intense (magenta, purple).
     */
    static int level(int argb) {
        int a = argb >>> 24;
        if (a < 40) return 0;
        float r = ((argb >> 16) & 255) / 255f, g = ((argb >> 8) & 255) / 255f, b = (argb & 255) / 255f;
        float mx = Math.max(r, Math.max(g, b)), mn = Math.min(r, Math.min(g, b)), d = mx - mn;
        float s = mx == 0 ? 0 : d / mx, h;
        if (s < 0.35f || d == 0) return 0;
        if (mx == r) h = 60 * (((g - b) / d) % 6);
        else if (mx == g) h = 60 * ((b - r) / d + 2);
        else h = 60 * ((r - g) / d + 4);
        if (h < 0) h += 360;
        if (h >= 250 && h < 340) return 4;
        if (h >= 165) return 1;
        if (h >= 75) return mx < 0.6f ? 2 : 1;
        if (h >= 40) return 2;
        return 3;
    }

    /** Motion between the frames, then each 5-minute step's intensity at the center. */
    static JSONObject analyze(int[] old, int[] now, double dtMin, long t0) throws Exception {
        int cOld = 0, cNow = 0;
        for (int i = 0; i < N * N; i++) {
            if (old[i] > 0) cOld++;
            if (now[i] > 0) cNow++;
        }
        int S = (int) Math.min(16, Math.ceil(dtMin * 1.25)), bx = 0, by = 0;
        double best = -1;
        if (cOld >= 20 && cNow >= 20) {
            for (int dy = -S; dy <= S; dy++) {
                for (int dx = -S; dx <= S; dx++) {
                    double sc = 0;
                    for (int y = Math.max(0, -dy); y < Math.min(N, N - dy); y++) {
                        int ro = y * N, rn = (y + dy) * N;
                        for (int x = Math.max(0, -dx); x < Math.min(N, N - dx); x++) {
                            int a = old[ro + x];
                            if (a == 0) continue;
                            int b = now[rn + x + dx];
                            if (b > 0) sc += Math.min(a, b);
                        }
                    }
                    sc -= 0.02 * (dx * dx + dy * dy);
                    if (sc > best) {
                        best = sc;
                        bx = dx;
                        by = dy;
                    }
                }
            }
        }
        boolean conf = best >= 0.25 * Math.min(cOld, cNow) && cOld >= 20;
        if (!conf) {
            bx = 0;
            by = 0;
        }
        double vx = bx / dtMin, vy = by / dtMin; // pixels (about miles) per minute; +x east, +y south
        double c = (N - 1) / 2.0;
        JSONArray series = new JSONArray();
        int first = -1, end = -1, peak = 0;
        for (int k = 0; k <= 12; k++) {
            double t = k * 5, px = c - vx * t, py = c - vy * t;
            int lv = sample(now, px, py);
            series.put(lv);
            peak = Math.max(peak, lv);
        }
        int s0 = series.getInt(0);
        for (int k = 1; k <= 12; k++) {
            int lv = series.getInt(k);
            if (s0 == 0 && lv > 0 && first < 0) first = k * 5;
            if (s0 > 0 && lv == 0 && end < 0 && (k == 12 || series.getInt(Math.min(12, k + 1)) == 0)) end = k * 5;
        }
        // Nearest echo now, for "light rain 18 mi WSW"
        double nd = 999, nb = 0;
        int nl = 0;
        for (int y = 0; y < N; y++) for (int x = 0; x < N; x++) {
            int lv = now[y * N + x];
            if (lv == 0) continue;
            double d = Math.hypot(x - c, y - c) * HALF * 2 / N;
            if (d < nd) {
                nd = d;
                nb = (Math.toDegrees(Math.atan2(x - c, c - y)) + 360) % 360;
                nl = lv;
            }
        }
        double mph = Math.hypot(vx, vy) * 60 * HALF * 2 / N;
        JSONObject o = new JSONObject();
        o.put("at", t0).put("dt", Math.round(dtMin * 10) / 10.0).put("series", series).put("now", s0).put("start", first).put("end", end)
                .put("peak", peak).put("mph", Math.round(mph)).put("dir", Math.round((Math.toDegrees(Math.atan2(vx, -vy)) + 360) % 360))
                .put("conf", conf).put("echo", cNow).put("near", nd > 900 ? -1 : Math.round(nd)).put("nearDir", Math.round(nb)).put("nearLv", nl);
        return o;
    }

    /** Intensity around a point: needs at least two echo pixels in the 3 x 3 block, so a speck doesn't count. */
    static int sample(int[] g, double px, double py) {
        int cx = (int) Math.round(px), cy = (int) Math.round(py), n = 0, mx = 0;
        for (int y = cy - 1; y <= cy + 1; y++) for (int x = cx - 1; x <= cx + 1; x++) {
            if (x < 0 || y < 0 || x >= N || y >= N) continue;
            int lv = g[y * N + x];
            if (lv > 0) {
                n++;
                mx = Math.max(mx, lv);
            }
        }
        return n >= 2 ? mx : 0;
    }

    static String cardinal(double deg) {
        String[] d = {"N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"};
        return d[(int) Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
    }
}
