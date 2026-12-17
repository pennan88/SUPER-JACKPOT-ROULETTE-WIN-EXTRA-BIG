# 👯 the room server: docker build -t sjr-rooms server
FROM node:24-alpine
LABEL org.opencontainers.image.source=https://github.com/Nickztar/SUPER-JACKPOT-ROULETTE-WIN-EXTRA-BIG
WORKDIR /app
COPY rooms.mjs .
USER node
EXPOSE 8080
CMD ["node", "rooms.mjs"]
