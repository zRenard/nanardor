FROM docker.io/library/php:8.2-apache
RUN docker-php-ext-install pdo_mysql && a2enmod rewrite headers
