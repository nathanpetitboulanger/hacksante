# Relais: single image = Angular build served from ASP.NET Core wwwroot (spec §3.7).
# Same contract as the mockup: image relais-web:latest, port 8000, volume /app/data, health /api/health.

FROM node:22-alpine AS front
WORKDIR /front
COPY app/frontend/package.json app/frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY app/frontend/ ./
RUN npx ng build --configuration production          # → dist/carebridge-frontend/browser

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS back
WORKDIR /src
# Restore first so the NuGet layer is cached while only sources change.
COPY app/backend/CareBridge.sln ./
COPY app/backend/CareBridgeApi/CareBridgeApi.csproj CareBridgeApi/
RUN dotnet restore CareBridgeApi/CareBridgeApi.csproj
COPY app/backend/ ./
RUN dotnet publish CareBridgeApi/CareBridgeApi.csproj -c Release -o /out --no-restore \
 && test -f /out/Seed/excel/jeunes.json && test -f /out/Seed/generated/personas.json

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=back /out ./
COPY --from=front /front/dist/carebridge-frontend/browser ./wwwroot
# HTTP_PORTS is cleared so Kestrel binds ASPNETCORE_URLS only (no override warning).
ENV ASPNETCORE_URLS=http://0.0.0.0:8000 HTTP_PORTS= ASPNETCORE_ENVIRONMENT=Production \
    ConnectionStrings__DefaultConnection="Data Source=/app/data/relais-app.db" \
    DOTNET_CLI_TELEMETRY_OPTOUT=1
# App files stay root-owned and read-only; only the database directory belongs to uid 1000
# (same uid as the VPS data directory, see deploy/deploy.sh).
RUN mkdir -p /app/data && chown 1000:1000 /app/data
USER 1000:1000
EXPOSE 8000
ENTRYPOINT ["dotnet", "CareBridgeApi.dll"]
