import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { sendBot } from "./bot";

const pathData = `${import.meta.dir}/data.json`;
dayjs.extend(utc);
dayjs.extend(timezone);

const baseURL = "https://www.linkedin.com/voyager/api/graphql";

type IncludedFirst = {
  numLikes: number;
  numComments: number;
  numImpressions: number;
  numShares: number;
};

type IncludedThird = {
  commentary: {
    text: {
      text: string;
    };
  };
};

type Post = {
  included: (IncludedFirst & IncludedThird)[];
};

function log(message: string) {
  console.log(`[${new Date().toISOString()}] ${message}`);
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const linkedinCookie = requireEnv("LINKEDIN_COOKIE");
const linkedinCsrfToken = requireEnv("LINKEDIN_CSRF_TOKEN");

const getPost = async () => {
  const params = {
    includeWebMetadata: "true",
    variables: `(count:20,start:0,profileUrn:urn%3Ali%3Afsd_profile%3AACoAAC5l4cEBAOa0j_RBD8LEYzPtzIDdWfJW8SE)`,
    queryId: "voyagerFeedDashProfileUpdates.20c70fe0314184158516a7ec004c0408",
  };

  const fullURL = `${baseURL}?includeWebMetadata=${params.includeWebMetadata}&variables=${params.variables}&queryId=${params.queryId}`;

  const res = await fetch(`${fullURL}`, {
    method: "GET",
    headers: {
      accept: "application/vnd.linkedin.normalized+json+2.1",
      "accept-language": "en-US,en;q=0.5",
      "csrf-token": linkedinCsrfToken,
      priority: "u=1, i",
      "sec-ch-ua": '"Chromium";v="152", "Not?A_Brand";v="24", "Brave";v="152"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "sec-fetch-dest": "empty",
      "sec-fetch-mode": "cors",
      "sec-fetch-site": "same-origin",
      "sec-gpc": "1",
      "x-li-lang": "en_US",
      "x-li-page-instance":
        "urn:li:page:d_flagship3_profile_view_base_recent_activity_content_view;71e5a789-10a7-4888-83ac-dbb8cd6c3727",
      "x-li-track":
        '{"clientVersion":"1.13.46429","mpVersion":"1.13.46429","osName":"web","timezoneOffset":7,"timezone":"Asia/Jakarta","deviceFormFactor":"DESKTOP","mpName":"voyager-web","displayDensity":1,"displayWidth":1680,"displayHeight":1050}',
      "x-restli-protocol-version": "2.0.0",
      cookie: linkedinCookie,
      Referer:
        "https://www.linkedin.com/in/oktavian-yoga-80183b198/recent-activity/all/",
    },
    body: null,
  });

  if (!res.ok) {
    const errText = await res.text();
    const errMsg = `Terjadi Kesalahan: ${errText || res.statusText}`;
    await sendBot(errMsg);
    throw new Error(errMsg);
  }

  const json = (await res.json()) as Post;

  const numLikes = json.included[0]?.numLikes ?? 0;
  const numComments = json.included[0]?.numComments ?? 0;
  const numShares = json.included[0]?.numShares ?? 0;
  const numImpressions = json.included[0]?.numImpressions ?? 0;
  const text = json.included[2]?.commentary.text.text ?? "";

  const data = {
    text,
    numLikes,
    numComments,
    numShares,
    numImpressions,
  };

  log("Berhasil Get Data");
  // console.log(data);

  return data;
};

const postPost = async (caption: string) => {
  const body = {
    variables: {
      entity: {
        entity: {
          commentary: {
            text: caption,
            // text: "test \\n\\nhalo semua hohohohohohadadada\\n\\n\\ngerrr gesa",
            attributesV2: [],
          },
        },
        resourceKey: "urn:li:share:7480692712564764673",
      },
      updateUrn:
        "urn:li:fsd_update:(urn:li:activity:7480692712984203264,MEMBER_SHARES,EMPTY,DEFAULT,false)",
    },
    queryId:
      "voyagerContentcreationDashShares.f2afb8a73071c94140f970bdb7e48fb3",
  };
  const res = await fetch(
    "https://www.linkedin.com/voyager/api/graphql?action=execute&queryId=voyagerContentcreationDashShares.f2afb8a73071c94140f970bdb7e48fb3",
    {
      headers: {
        accept: "application/vnd.linkedin.normalized+json+2.1",
        "accept-language": "en-US,en;q=0.5",
        "content-type": "application/json; charset=UTF-8",
        "csrf-token": linkedinCsrfToken,
        priority: "u=1, i",
        "sec-ch-ua":
          '"Chromium";v="152", "Not?A_Brand";v="24", "Brave";v="152"',
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"Windows"',
        "sec-fetch-dest": "empty",
        "sec-fetch-mode": "cors",
        "sec-fetch-site": "same-origin",
        "sec-gpc": "1",
        "x-li-lang": "en_US",
        "x-li-page-instance":
          "urn:li:page:d_flagship3_profile_view_base_recent_activity_content_view;ddeddc74-0c2f-48d4-9eca-1c82c132731c",
        "x-li-pem-metadata":
          "Voyager - Sharing - EditShare=sharing-edit-content",
        "x-li-track":
          '{"clientVersion":"1.13.46359","mpVersion":"1.13.46359","osName":"web","timezoneOffset":7,"timezone":"Asia/Jakarta","deviceFormFactor":"DESKTOP","mpName":"voyager-web","displayDensity":1,"displayWidth":1680,"displayHeight":1050}',
        "x-restli-protocol-version": "2.0.0",
        cookie: linkedinCookie,
        Referer:
          "https://www.linkedin.com/in/oktavian-yoga-80183b198/recent-activity/all/",
      },
      body: JSON.stringify(body),
      method: "POST",
    },
  );

  if (!res.ok) {
    const errText = await res.text();
    const errMsg = `Terjadi Kesalahan: ${errText || res.statusText}`;
    await sendBot(errMsg);
    throw new Error(errMsg);
  }

  log("Berhasil Update Post");
};

const readData = async () => {
  const file = Bun.file(pathData);

  const contents = (await file.json()) as Awaited<ReturnType<typeof getPost>>;
  return contents;
};

// Start

const post = await getPost();
const { numLikes, numComments, numShares, text, numImpressions } = post;

const old = await readData();
log("Berhasil Read Old Data");

const updatedAt = dayjs().tz("Asia/Jakarta").format("HH:mm [GMT] Z");
const nextUpdated = dayjs()
  .add(5, "minutes")
  .tz("Asia/Jakarta")
  .format("HH:mm [GMT] Z");

const caption = `this post has 
${numLikes} like${numLikes > 1 ? "s" : ""},
${numComments} comment${numComments > 1 ? "s" : ""},
${numShares} share${numShares > 1 ? "s" : ""},
${numImpressions} impression${numImpressions > 1 ? "s" : ""},

last Updated: ${updatedAt}

will be updated at every 5 minutes only if theres a changes in likes, comments, or impressions


or if linkedin doesnt block this account :)
`;

// only update if all of them not the same
// console.log("old", old);
// console.log("post", post);
const isUpdate =
  numLikes !== old.numLikes ||
  numComments !== old.numComments ||
  numImpressions !== old.numImpressions;

if (isUpdate) {
  await Bun.write(
    pathData,
    JSON.stringify(
      {
        numLikes,
        numComments,
        numImpressions,
      },
      null,
      2,
    ),
  );

  await postPost(caption);
} else {
  log("Nothing Updated");
}
