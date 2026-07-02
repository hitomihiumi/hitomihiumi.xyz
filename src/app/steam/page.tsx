"use client";

import React, { useEffect, useState } from "react";

import { Flex, Text, Grid, RevealFx, Accordion } from "@once-ui-system/core";
import { GameCard, SteamProfile } from "@/components";
import { ExtendedSteamGame, ExtendedSteamProfile } from "@/types/types";

import styles from "../../components/steam/page.module.scss";
import { Birthday } from "@/components/components/Birthday";

export default function Page() {
  const [games, setGames] = useState<ExtendedSteamGame[]>([]);
  const [profile, setProfile] = useState<ExtendedSteamProfile | null>(null);

  useEffect(() => {
      const cacheKey = "steam-games-76561198904028626";
      const cached = localStorage.getItem(cacheKey);
      const now = Date.now();

      if (cached) {
          const { timestamp, data } = JSON.parse(cached);
          if (now - timestamp < 600_000) {
              setGames(data);
              return;
          }
      }

    fetch("/api/v2/steam/user/76561198904028626/games/recently")
        .then((res) => {
          if (!res.ok) throw new Error("Failed to fetch games");
          return res.json();
        })
        .then((data) => {
          if (data?.response?.games) {
            setGames(data.response.games);
            localStorage.setItem(cacheKey, JSON.stringify({ timestamp: now, data: data.response.games }));
          }
        })
        .catch((err) => console.error("Games fetch error:", err));
  }, []);

  useEffect(() => {
      const cacheKey = "steam-76561198904028626";
      const cached = localStorage.getItem(cacheKey);
      const now = Date.now();

      if (cached) {
          const { timestamp, data } = JSON.parse(cached);
          if (now - timestamp < 600_000) {
              setProfile(data);
              return;
          }
      }

    fetch("/api/v2/steam/user/76561198904028626")
        .then((res) => {
          if (!res.ok) throw new Error("Failed to fetch profile");
          return res.json();
        })
        .then((data) => {
          if (data?.response?.players?.[0]) {
            setProfile(data.response.players[0]);
            localStorage.setItem(cacheKey, JSON.stringify({ timestamp: now, data: data.response.players[0] }));
          }
        })
        .catch((err) => console.error("Profile fetch error:", err));
  }, []);

  return (
      <Flex fill direction={"column"} gap={"s"} horizontal={"center"} vertical={"center"}>
        <Birthday/>

        {profile && (
            <RevealFx delay={0.2} translateY={0.5} horizontal={"center"}>
              <SteamProfile profileData={profile} className={styles.steamProfile} />
            </RevealFx>
        )}

        {games && games.length > 0 && (
            <RevealFx delay={0.4} translateY={1} horizontal={"center"} fit>
              <Accordion title={"Recently Played Games"}>
                <Flex
                    direction={"column"}
                    fit
                    padding={"16"}
                    gap={"16"}
                    horizontal={"center"}
                    background={"page"}
                    radius={"l"}
                    border={"neutral-alpha-medium"}
                    overflow={"hidden"}
                >
                  <Text variant={"heading-strong-m"}>Recently Played Games</Text>
                  <Grid
                      columns={"4"}
                      gap={"16"}
                      s={{ columns: "2" }}
                      m={{ columns: "3" }}
                  >
                    {games.map((game, idx) => (
                        <Flex key={game.appid}>
                          {game.library_capsule_2x && (
                              <GameCard data={game} size={"xl"} />
                          )}
                        </Flex>
                    ))}
                  </Grid>
                </Flex>
              </Accordion>
            </RevealFx>
        )}
      </Flex>
  );
}