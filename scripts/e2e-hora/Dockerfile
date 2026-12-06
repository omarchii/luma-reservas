# Las pruebas de navegador a la hora que se elija (scripts/e2e-hora.cjs). La imagen oficial de Playwright ya trae
# Chromium y sus dependencias; se le suman el Node y el pnpm del proyecto y libfaketime, que adelanta o atrasa el
# reloj de todo el proceso (servidor, PGlite y Chromium) sin tocar el código de la app. Solo corre en Linux: por eso
# va en un contenedor.
# La versión la pasa scripts/e2e-hora.cjs, leída de node_modules/@playwright/test.
ARG PLAYWRIGHT_VERSION=1.65.1
FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT_VERSION}-noble

ARG NODE_VERSION=22.23.4
ARG PNPM_VERSION=11.1.1

RUN apt-get update \
  && apt-get install -y --no-install-recommends faketime xz-utils ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

RUN curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" \
  | tar -xJ -C /opt \
  && ln -s "/opt/node-v${NODE_VERSION}-linux-x64" /opt/node
ENV PATH="/opt/node/bin:${PATH}"
RUN npm install -g "pnpm@${PNPM_VERSION}" && node --version && pnpm --version

# La hora del estudio: lo que se pida («2026-12-05 22:30») es hora de Cancún.
ENV TZ=America/Cancun
# Los temporizadores (setTimeout, la espera de Playwright) siguen con el reloj de verdad; solo cambia la fecha.
ENV FAKETIME_DONT_FAKE_MONOTONIC=1
# Sin esto Chromium gira sin parar (20 núcleos al 100 %) con el reloj corrido: sus esperas con fecha no se acomodan bien.
ENV FAKETIME_FORCE_MONOTONIC_FIX=0
ENV FAKETIME_DONT_RESET=1
# Las fechas de los archivos se quedan como son: si no, el servidor de desarrollo cree que todo cambió y recompila.
ENV NO_FAKE_STAT=1
ENV CI=

WORKDIR /app
COPY correr.sh /usr/local/bin/correr-e2e-hora
RUN sed -i 's/\r$//' /usr/local/bin/correr-e2e-hora && chmod +x /usr/local/bin/correr-e2e-hora
ENTRYPOINT ["correr-e2e-hora"]
