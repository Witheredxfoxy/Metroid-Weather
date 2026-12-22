package com.blake.metroidweather;

/** Sunrise and sunset (NOAA's simplified solar equations), good to about a minute. */
final class Sun {
    private Sun() {
    }

    /** {sunrise, sunset} in epoch ms for the UTC day containing t, or null when the sun doesn't rise or set. */
    static long[] times(double lat, double lon, long t) {
        double jd = t / 86_400_000.0 + 2440587.5;
        double n = Math.floor(jd - 2451545.0 + 0.0008) - lon / 360.0;
        double M = Math.toRadians((357.5291 + 0.98560028 * n) % 360);
        double C = 1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M);
        double lam = Math.toRadians((Math.toDegrees(M) + C + 180 + 102.9372) % 360);
        double jt = 2451545.0 + n + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * lam);
        double dec = Math.asin(Math.sin(lam) * Math.sin(Math.toRadians(23.4397)));
        double cw = (Math.sin(Math.toRadians(-0.833)) - Math.sin(Math.toRadians(lat)) * Math.sin(dec)) / (Math.cos(Math.toRadians(lat)) * Math.cos(dec));
        if (cw < -1 || cw > 1) return null;
        double w = Math.toDegrees(Math.acos(cw)) / 360.0;
        return new long[]{toMs(jt - w), toMs(jt + w)};
    }

    private static long toMs(double jd) {
        return Math.round((jd - 2440587.5) * 86_400_000.0);
    }

    /** The sun's height above the horizon in degrees at time t (negative below it). */
    static double altitude(double lat, double lon, long t) {
        double d = t / 86_400_000.0 + 2440587.5 - 2451545.0;
        double M = Math.toRadians((357.5291 + 0.98560028 * d) % 360);
        double C = Math.toRadians(1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
        double L = M + C + Math.toRadians(102.9372) + Math.PI, e = Math.toRadians(23.4397);
        double dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.sin(L) * Math.cos(e), Math.cos(L));
        double H = Math.toRadians(280.16 + 360.9856235 * d + lon) - ra, phi = Math.toRadians(lat);
        return Math.toDegrees(Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)));
    }

    /** The next sunrise and sunset after now (either may be tomorrow's). */
    static long[] next(double lat, double lon, long now) {
        long[] a = times(lat, lon, now), b = times(lat, lon, now + 86_400_000L);
        if (a == null || b == null) return null;
        long rise = a[0] > now ? a[0] : b[0], set = a[1] > now ? a[1] : b[1];
        return new long[]{rise, set};
    }
}
