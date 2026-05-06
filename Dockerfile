# Static HTML export — serve with nginx
FROM nginx:alpine
COPY --from=node:20-alpine /usr/local/bin/node /usr/local/bin/
COPY out/ /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
