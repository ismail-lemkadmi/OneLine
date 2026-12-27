FROM php:8.4-apache
RUN docker-php-ext-install pdo_mysql \
 && a2enmod headers \
 && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
 && printf 'expose_php=Off\ndisplay_errors=Off\nlog_errors=On\nmemory_limit=64M\n' > "$PHP_INI_DIR/conf.d/oneline.ini" \
 && sed -i 's/^Listen 80$/Listen ${PORT}/' /etc/apache2/ports.conf
ENV PORT=8080 ONELINE_SSE=0
WORKDIR /var/www/oneline
COPY deploy/site.conf /etc/apache2/sites-available/000-default.conf
COPY app/ app/
COPY public/ public/
COPY database/*.php database/
COPY database/migrations/ database/migrations/
COPY deploy/ deploy/
RUN find . -name '*.php' -exec php -l {} \; && apache2ctl -t -D DUMP_VHOSTS
CMD ["sh", "deploy/start.sh"]
