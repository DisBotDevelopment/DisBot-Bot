FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS base
USER $APP_UID
WORKDIR /app
EXPOSE 8080
EXPOSE 8081

FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
ARG BUILD_CONFIGURATION=Release
WORKDIR /src
COPY ["DisBot.LandingPage/DisBot.LandingPage.csproj", "DisBot.LandingPage/"]
RUN dotnet restore "DisBot.LandingPage/DisBot.LandingPage.csproj"
COPY . .
WORKDIR "/src/DisBot.LandingPage"
RUN dotnet build "./DisBot.LandingPage.csproj" -c $BUILD_CONFIGURATION -o /app/build

FROM build AS publish
ARG BUILD_CONFIGURATION=Release
RUN dotnet publish "./DisBot.LandingPage.csproj" -c $BUILD_CONFIGURATION -o /app/publish /p:UseAppHost=false

FROM base AS final
WORKDIR /app
COPY --from=publish /app/publish .
ENTRYPOINT ["dotnet", "DisBot.LandingPage.dll"]
