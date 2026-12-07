
FROM nginx:1.27-alpine

COPY <<'EOF' /etc/nginx/conf.d/default.conf
server {
    listen 8074 default_server;
    server_name _;

    root /usr/share/nginx/html;
    index explainer.html;

    location = / {
        try_files /explainer.html =404;
    }

    location = /calculator/ {
        try_files /calculator.html =404;
    }
    location = /calculator {
        return 301 /calculator/;
    }
    location = /calculator/analytics.js {
        try_files /analytics.js =404;
    }
    location = /calculator/analytics-config.js {
        try_files /analytics-config.js =404;
    }
    location = /calculator/analytics-consent.js {
        try_files /analytics-consent.js =404;
    }
    location = /calculator/calc-math.js {
        try_files /calc-math.js =404;
    }
    location = /calculator/input-telemetry.js {
        try_files /input-telemetry.js =404;
    }
    location = /calculator/assets/favicon.svg {
        try_files /assets/favicon.svg =404;
    }
    location = /calculator/assets/CoreStory-Logo-Rev-Gold-RGB.svg {
        try_files /assets/CoreStory-Logo-Rev-Gold-RGB.svg =404;
    }

    location /assets/ {
        add_header Cache-Control "public, max-age=300";
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "DENY" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
        add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' https://posthog.lab.corestory.ai https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com https://*.g.doubleclick.net https://*.google.com; connect-src 'self' https://posthog.lab.corestory.ai https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.g.doubleclick.net https://*.google.com; frame-ancestors 'none';" always;
        add_header Strict-Transport-Security "max-age=31536000" always;
    }

    location / {
        try_files $uri $uri/ =404;
        add_header Cache-Control "public, max-age=300";
        add_header X-Content-Type-Options "nosniff" always;
        add_header X-Frame-Options "DENY" always;
        add_header Referrer-Policy "strict-origin-when-cross-origin" always;
        add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' https://posthog.lab.corestory.ai https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com https://*.g.doubleclick.net https://*.google.com; connect-src 'self' https://posthog.lab.corestory.ai https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.g.doubleclick.net https://*.google.com; frame-ancestors 'none';" always;
        add_header Strict-Transport-Security "max-age=31536000" always;
    }

    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' https://posthog.lab.corestory.ai https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://*.google-analytics.com https://*.googletagmanager.com https://*.g.doubleclick.net https://*.google.com; connect-src 'self' https://posthog.lab.corestory.ai https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://*.g.doubleclick.net https://*.google.com; frame-ancestors 'none';" always;
    add_header Strict-Transport-Security "max-age=31536000" always;

    location = /healthz {
        access_log off;
        default_type text/plain;
        return 200 "ok\n";
    }

    gzip on;
    gzip_types text/css application/javascript image/svg+xml application/json;
    gzip_min_length 1024;
}
EOF

COPY src/pages/ /usr/share/nginx/html/

ARG SHIP_MATH_POSTHOG_KEY=""
RUN if [ -n "$SHIP_MATH_POSTHOG_KEY" ]; then \
      sed -i "s|phc_REPLACE_WITH_SELF_HOSTED_PROJECT_KEY|$SHIP_MATH_POSTHOG_KEY|g" \
        /usr/share/nginx/html/*.html && \
      ! grep -q 'phc_REPLACE_WITH_SELF_HOSTED_PROJECT_KEY' /usr/share/nginx/html/*.html && \
      echo "analytics: project key substituted"; \
    else \
      echo "WARNING: SHIP_MATH_POSTHOG_KEY unset — this artifact ships with analytics DISABLED and will report no events."; \
    fi

EXPOSE 8074

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s \
    CMD wget -q --spider http://127.0.0.1:8074/healthz || exit 1
