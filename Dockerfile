# Relais: single image = Angular build served from ASP.NET Core wwwroot (spec §3.7).
# Same contract as the mockup: port 8000, volume /app/data, health /api/health.

FROM node:22-alpine AS front
WORKDIR /front
COPY app/frontend/package.json app/frontend/package-lock.json ./
RUN npm ci
COPY app/frontend/ ./
RUN npx ng build --configuration production          # → dist/carebridge-frontend/browser

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS back
WORKDIR /src
COPY app/backend/ ./
RUN dotnet publish CareBridgeApi/CareBridgeApi.csproj -c Release -o /out

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=back /out ./
COPY --from=front /front/dist/carebridge-frontend/browser ./wwwroot
ENV ASPNETCORE_URLS=http://0.0.0.0:8000 ASPNETCORE_ENVIRONMENT=Production \
    ConnectionStrings__DefaultConnection="Data Source=/app/data/relais-app.db"
RUN mkdir -p /app/data && chown -R 1000:1000 /app
USER 1000:1000
EXPOSE 8000
ENTRYPOINT ["dotnet", "CareBridgeApi.dll"]
