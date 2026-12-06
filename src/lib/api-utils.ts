import { Client, User, UserFlagsString, Presence } from "discord.js";
import {
  ExtendedSteamProfile,
  ExtendedSteamResponse,
  ExtendedSteamUsers,
  SteamResponse,
  SteamUsers,
  SteamGame,
} from "@/types/api-types";
import axios from "axios";
import * as cheerio from "cheerio";

export function getFlags(flags: UserFlagsString[]) {
  let badges: string[] = [];

  flags.forEach((flag) => {
    switch (flag) {
      case "Staff":
        badges.push("Discord Employee");
        break;
      case "Partner":
        badges.push("Partnered Server Owner");
        break;
      case "BugHunterLevel1":
        badges.push("Bug Hunter Level 1");
        break;
      case "BugHunterLevel2":
        badges.push("Bug Hunter Level 2");
        break;
      case "HypeSquadOnlineHouse1":
        badges.push("House of Bravery");
        break;
      case "HypeSquadOnlineHouse2":
        badges.push("House of Brilliance");
        break;
      case "HypeSquadOnlineHouse3":
        badges.push("House of Balance");
        break;
      case "PremiumEarlySupporter":
        badges.push("Early Supporter");
        break;
      case "VerifiedDeveloper":
        badges.push("Verified Developer");
        break;
      case "ActiveDeveloper":
        badges.push("Active Developer");
        break;
      case "CertifiedModerator":
        badges.push("Certified Moderator");
        break;
      case "VerifiedBot":
        badges.push("Verified Bot");
        break;
    }
  });

  return badges;
}

export function getSize(size: number) {
  switch (size) {
    case 16:
    case 32:
    case 64:
    case 128:
    case 256:
    case 512:
    case 1024:
    case 2048:
    case 4096:
      return size;
    default:
      return 4096;
  }
}

export async function getAllUserData(client: Client, user: User) {
  let badges: string[] = [];
  let avatarURL: string = "";
  let bannerURL: string = "";
  let avatarDecorationURL: string = "";
  let presence: any = {};

  let data = {
    ...(user.toJSON() as object),
    badges,
    avatarURL,
    bannerURL,
    avatarDecorationURL,
    presence,
  };

  if (user.flags) data.badges = getFlags(user.flags.toArray());
  // @ts-ignore
  if (user.avatarURL({ size: 4096 })) data.avatarURL = user.avatarURL({ size: 4096 });
  // @ts-ignore
  if (user.bannerURL({ size: 4096 })) data.bannerURL = user.bannerURL({ size: 4096 });
  // @ts-ignore
  if (user.avatarDecorationURL({ size: 4096 })) data.avatarDecorationURL = user.avatarDecorationURL({ size: 4096 });

  try {
    if (process.env.BASE_GUILD) {
      const guild = await client.guilds.fetch(process.env.BASE_GUILD);
      const member = guild.members.cache.get(user.id);
      if (member) {
        let { status, activities, clientStatus } = member.presence as Presence;
        data.presence = { status, activities, clientStatus };
      }
    }
  } catch (e) {
    // Ignore presence errors
  }
  return data;
}

export function excludeGame(response: SteamResponse): SteamResponse {
  if (process.env.EXCLUDED_GAMES) {
    response.response.games = response.response.games.filter(
      (game) =>
        // @ts-ignore
        !process.env.EXCLUDED_GAMES.split(",")
          .map((value) => Number(value))
          .includes(game.appid),
    );
    response.response.total_count = response.response.games.length;
  }
  return response;
}

const STEAM_ASSETS = "https://shared.cloudflare.steamstatic.com/community_assets/images/";

function steamAsset(path?: string | null): string | null {
  if (!path) return null;
  return path.startsWith("http") ? path : STEAM_ASSETS + path;
}

async function steamApi(path: string, steamid: string): Promise<any | null> {
  try {
    const res = await fetch(
      `https://api.steampowered.com/${path}?key=${process.env.STEAM_API_KEY}&steamid=${steamid}`,
      { cache: "no-store" },
    );
    if (!res.ok) return null;
    return (await res.json())?.response ?? null;
  } catch {
    return null;
  }
}

// Scraping the profile page often fails from cloud IPs (Vercel), so it is only a fallback
async function scrapeProfile(url: string) {
  try {
    const { data } = await axios.get(url, {
      timeout: 5000,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    const $ = cheerio.load(data);
    return {
      background:
        $(".profile_background_image").children("video").attr("poster") ||
        $(".profile_animated_background").children("video").children("source").attr("src") ||
        null,
      isBackgrounAnimated: $(".profile_animated_background").length > 0,
      frame: $(".profile_avatar_frame").children("picture").children("img").attr("src") || null,
      level: parseInt($(".friendPlayerLevelNum").first().text()) || 0,
      avatarfull:
        $(".playerAvatarAutoSizeInner").children("picture").children("img").attr("srcset") ||
        undefined,
      badge: {
        icon: $(".badge_icon.small").attr("src") || undefined,
        name: $(".favorite_badge_description").children(".name.ellipsis").text() || undefined,
      },
    };
  } catch (e) {
    return null;
  }
}

export async function extendProfile(response: SteamUsers): Promise<ExtendedSteamUsers> {
  let newRes: ExtendedSteamUsers = {
    response: {
      players: [],
    },
  };
  for (const player of response.response.players) {
    const [levelRes, itemsRes] = await Promise.all([
      steamApi("IPlayerService/GetSteamLevel/v1/", player.steamid),
      steamApi("IPlayerService/GetProfileItemsEquipped/v1/", player.steamid),
    ]);

    let level: number = levelRes?.player_level ?? 0;
    let frame = steamAsset(itemsRes?.avatar_frame?.image_large);
    let background =
      steamAsset(itemsRes?.profile_background?.image_large) ||
      steamAsset(itemsRes?.profile_background?.movie_webm);
    let isBackgrounAnimated = Boolean(itemsRes?.profile_background?.movie_webm);
    let badge: { icon?: string; name?: string } = {};
    let avatarfull = player.avatarfull;

    // Fill whatever the API didn't give us from the profile page
    if (!level || !frame || !background) {
      const scraped = await scrapeProfile(player.profileurl);
      if (scraped) {
        level = level || scraped.level;
        frame = frame || scraped.frame;
        if (!background) {
          background = scraped.background;
          isBackgrounAnimated = scraped.isBackgrounAnimated;
        }
        avatarfull = scraped.avatarfull || avatarfull;
        badge = scraped.badge;
      }
    }

    newRes.response.players.push({
      ...player,
      avatarfull,
      background,
      isBackgrounAnimated,
      frame,
      level,
      badge,
    } as ExtendedSteamProfile);
  }

  return newRes;
}

export function extendResponce(response: SteamResponse): ExtendedSteamResponse {
  let newRes: ExtendedSteamResponse = {
    response: {
      total_count: response.response.total_count,
      games: [],
    },
  };

  response.response.games.forEach((game) => {
    newRes.response.games.push({
      ...game,
      library_capsule: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/library_600x900.jpg`,
      library_capsule_2x: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/library_600x900_2x.jpg`,
      library_small_capsule: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/capsule_231x87.jpg`,
      library_small_capsule_2x: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/capsule_231x87_2x.jpg`,
      library_header: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/header.jpg`,
      library_header_2x: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/header_2x.jpg`,
      library_logo: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/logo.png`,
      library_logo_2x: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/logo_2x.png`,
      library_hero: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/library_hero.jpg`,
      library_hero_2x: `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appid}/library_hero_2x.jpg`,
    });
  });

  return newRes;
}

export function processResponse(response: SteamResponse): ExtendedSteamResponse {
  return extendResponce(excludeGame(response));
}
