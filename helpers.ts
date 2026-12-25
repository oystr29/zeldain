import { ELEMENT_NODE, TEXT_NODE, parse, type Node } from "ultrahtml";
import { querySelector } from "ultrahtml/selector";
import { sendBot } from "./bot";

export const pathData = `${import.meta.dir}/data.json`;
export const postActivityUrn =
  process.env.LINKEDIN_POST_ACTIVITY_URN ||
  "urn:li:activity:7480692712984203264";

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

export function log(message: string) {
  console.log(`[${new Date().toISOString()}] ${message}`);
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const reqGetPost = async () => {
  const linkedinCookie = requireEnv("LINKEDIN_COOKIE");
  const linkedinCsrfToken = requireEnv("LINKEDIN_CSRF_TOKEN");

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
  return res;
};

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const decodeHtmlEntities = (text: string): string =>
  text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

export const extractNodeText = (node: Node | null | undefined): string => {
  if (!node) return "";
  if (node.type === TEXT_NODE) return decodeHtmlEntities(node.value);
  if (node.type === ELEMENT_NODE && node.name === "br") return "\n";
  if ("children" in node && Array.isArray(node.children)) {
    return node.children.map(extractNodeText).join("");
  }
  return "";
};

export const parsePostCaption = (html: string): string => {
  const doc = parse(html);
  const captionEl = querySelector(doc, '[data-testid="expandable-text-box"]');
  return extractNodeText(captionEl);
};

export const parsePostFromHtml = (
  html: string,
  activityUrn = postActivityUrn,
) => {
  const doc = parse(html);
  const captionEl = querySelector(doc, '[data-testid="expandable-text-box"]');
  const text = extractNodeText(captionEl);

  const analyticsEl = querySelector(
    doc,
    'a[href*="/analytics/post-summary/"]',
  );
  const analyticsText = extractNodeText(analyticsEl);
  const impressionsMatch = analyticsText.match(/([\d,]+)\s+impressions?/i);
  const numImpressions = impressionsMatch?.[1]
    ? Number(impressionsMatch[1].replace(/,/g, ""))
    : 0;

  const escapedUrn = escapeRegExp(activityUrn);

  const reactionRegex = new RegExp(
    `"id":"ReactionType_[A-Z_]+_${escapedUrn}"\\}\\}\\},"value":\\{"\\$case":"intValue","intValue":(\\d+)\\}`,
    "g",
  );
  let numLikes = 0;
  for (const match of html.matchAll(reactionRegex)) {
    numLikes += Number(match[1] ?? 0);
  }

  const commentMatch = html.match(
    new RegExp(
      `"id":"commentCount-${escapedUrn}"\\}\\}\\},"value":\\{"\\$case":"intValue","intValue":(\\d+)\\}`,
    ),
  );
  const numComments = commentMatch?.[1] ? Number(commentMatch[1]) : 0;

  const repostMatch = html.match(
    new RegExp(
      `"id":"repostCount-${escapedUrn}"\\}\\}\\},"value":\\{"\\$case":"intValue","intValue":(\\d+)\\}`,
    ),
  );
  const numShares = repostMatch?.[1] ? Number(repostMatch[1]) : 0;

  return {
    text,
    numLikes,
    numComments,
    numShares,
    numImpressions,
  };
};

export const reqGetPostCaption = async (activityUrn = postActivityUrn) => {
  const linkedinCookie = requireEnv("LINKEDIN_COOKIE");
  const fullURL = `https://www.linkedin.com/feed/update/${activityUrn}/`;

  const res = await fetch(fullURL, {
    method: "GET",
    headers: {
      accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/jxl,image/avif,image/webp,image/apng,*/*;q=0.8",
      "accept-language": "en-US,en;q=0.9",
      "cache-control": "max-age=0",
      priority: "u=0, i",
      "sec-ch-ua": '"Brave";v="159", "Not/A)Brand";v="8", "Chromium";v="159"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "sec-fetch-dest": "document",
      "sec-fetch-mode": "navigate",
      "sec-fetch-site": "same-origin",
      "sec-fetch-user": "?1",
      "sec-gpc": "1",
      "upgrade-insecure-requests": "1",
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36",
      cookie: linkedinCookie,
    },
    body: null,
  });

  if (!res.ok) {
    return res;
  }

  const html = await res.text();
  const { text, numLikes, numComments, numShares, numImpressions } =
    parsePostFromHtml(html, activityUrn);

  const payload: Post = {
    included: [
      {
        numLikes,
        numComments,
        numShares,
        numImpressions,
        commentary: { text: { text: "" } },
      },
      {
        numLikes: 0,
        numComments: 0,
        numShares: 0,
        numImpressions: 0,
        commentary: { text: { text: "" } },
      },
      {
        numLikes: 0,
        numComments: 0,
        numShares: 0,
        numImpressions: 0,
        commentary: { text: { text } },
      },
    ],
  };

  return new Response(JSON.stringify(payload), {
    status: res.status,
    statusText: res.statusText,
    headers: {
      "content-type": "application/json; charset=utf-8",
    },
  });
};

export const getPostCaption = async (activityUrn = postActivityUrn) => {
  const res = await reqGetPostCaption(activityUrn);
  if (!res.ok) {
    const errText = await res.text();
    const errMsg = `Terjadi Kesalahan: ${errText || res.statusText}`;
    await sendBot(errMsg);
    throw new Error(errMsg);
  }

  const json = (await res.json()) as Post;
  const caption = json.included[2]?.commentary.text.text ?? "";

  log("Berhasil Get Caption");
  return caption;
};

export const reqPostPost = async (caption: string) => {
  const linkedinCookie = requireEnv("LINKEDIN_COOKIE");
  const linkedinCsrfToken = requireEnv("LINKEDIN_CSRF_TOKEN");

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
  return res;
};

const updateNormShareRequestId =
  "com.linkedin.sdui.sharing.requests.UpdateNormShare";

const makeMemoryState = (
  key: string,
  originalProtoCase: string,
  value: unknown,
  extra: Record<string, unknown> = {},
) => ({
  key,
  namespace: "MemoryNamespace",
  value,
  originalProtoCase,
  ...extra,
  protoKey: {
    $type: "proto.sdui.Key",
    value: {
      $case: "id",
      id: key,
    },
  },
});

const makeMemoryBinding = (key: string) => ({
  key,
  namespace: "MemoryNamespace",
});

export const buildUpdateNormShareBody = (
  caption: string,
  activityUrn = postActivityUrn,
) => {
  const stateKeyIds = [
    "ShareBoxeditingPostUrnBinding",
    "ShareBoxeditingPostNavigableUpdateKeyBinding",
    "ShareBoxcollectionRefBinding",
    "ShareBoxrichCommentaryTextMemoryBinding",
    "ShareBoxscheduledPublishTime",
    "ShareBoxshareLifeCycleState",
    "ShareBoxshareOriginBinding",
    "ShareBoxselectedVisibilitySettingString",
    "ShareBoxselectedCommentControl",
    "ShareBoxselectedGroup",
    "ShareBoxinitialVisibilitySettingString",
    "ShareBoxinitialCommentControl",
    "ShareBoxinitialGroup",
    "ShareBoxshareBoxMode",
    "ShareBoxeditingScheduledPost",
    "ShareBoxdetourType",
    "ShareBoxnbaProfileEntityUrnBinding",
    "ShareBoxmediaUrnBinding",
    "ShareBoxoriginalMediaUrnBinding",
    "ShareBoxparentUrnBinding",
    "ShareBoxshareboxSessionUrn",
    "ShareBoxautoSaveComposerGeneration",
    "ShareBoxsourceReferenceBinding",
    "ShareBoxonDraftRemovedWorkflowId",
    "ShareBoxonScheduledPostRemovedWorkflowId",
    "ShareBoxselectedActor",
    "ShareBoxmediaRemovedOnEdit",
    "media-creation-editor-newAltText",
    "media-creation-editor-hasAltTextChanged",
    "ShareBoxtestEventIdBinding",
    "ShareBoxsavedTestEventIdBinding",
    "ShareBoxliveVideoIdBinding",
    "media-creation-editor-pickedMedia",
    "ShareBoxcollaborators",
    "ShareBoxbrandPartnerEnable",
    "ShareBoxinitialBrandPartnerEnable",
  ];

  const requestedStateKeys = stateKeyIds.map((id) => ({
    key: {
      value: {
        $case: "id",
        id,
      },
    },
  }));

  const payload = {
    isBackgroundUpload: false,
    editingPostUrnString: makeMemoryBinding("ShareBoxeditingPostUrnBinding"),
    editingPostNavigableUpdateKey: makeMemoryBinding(
      "ShareBoxeditingPostNavigableUpdateKeyBinding",
    ),
    collectionRefBinding: makeMemoryBinding("ShareBoxcollectionRefBinding"),
    richCommentaryTextBinding: makeMemoryBinding(
      "ShareBoxrichCommentaryTextMemoryBinding",
    ),
    scheduledPublishTime: makeMemoryBinding("ShareBoxscheduledPublishTime"),
    shareLifeCycleState: makeMemoryBinding("ShareBoxshareLifeCycleState"),
    shareOrigin: makeMemoryBinding("ShareBoxshareOriginBinding"),
    visibilityType: makeMemoryBinding("ShareBoxselectedVisibilitySettingString"),
    commentControlType: makeMemoryBinding("ShareBoxselectedCommentControl"),
    groupId: makeMemoryBinding("ShareBoxselectedGroup"),
    initialVisibilityType: makeMemoryBinding(
      "ShareBoxinitialVisibilitySettingString",
    ),
    initialCommentControlType: makeMemoryBinding(
      "ShareBoxinitialCommentControl",
    ),
    initialGroupId: makeMemoryBinding("ShareBoxinitialGroup"),
    shareBoxMode: makeMemoryBinding("ShareBoxshareBoxMode"),
    editingScheduledPost: makeMemoryBinding("ShareBoxeditingScheduledPost"),
    detourType: makeMemoryBinding("ShareBoxdetourType"),
    nbaProfileEntityUrnString: makeMemoryBinding(
      "ShareBoxnbaProfileEntityUrnBinding",
    ),
    mediaUrnString: makeMemoryBinding("ShareBoxmediaUrnBinding"),
    originalMediaUrnString: makeMemoryBinding("ShareBoxoriginalMediaUrnBinding"),
    parentUrnString: makeMemoryBinding("ShareBoxparentUrnBinding"),
    shareboxSessionUrn: makeMemoryBinding("ShareBoxshareboxSessionUrn"),
    autoSaveGeneration: makeMemoryBinding("ShareBoxautoSaveComposerGeneration"),
    sourceReference: makeMemoryBinding("ShareBoxsourceReferenceBinding"),
    onDraftRemovedWorkflowId: makeMemoryBinding(
      "ShareBoxonDraftRemovedWorkflowId",
    ),
    onScheduledPostRemovedWorkflowId: makeMemoryBinding(
      "ShareBoxonScheduledPostRemovedWorkflowId",
    ),
    actorContext: makeMemoryBinding("ShareBoxselectedActor"),
    mediaRemovedOnEdit: makeMemoryBinding("ShareBoxmediaRemovedOnEdit"),
    videoAltText: makeMemoryBinding("media-creation-editor-newAltText"),
    hasVideoAltTextChanged: makeMemoryBinding(
      "media-creation-editor-hasAltTextChanged",
    ),
    testEventId: makeMemoryBinding("ShareBoxtestEventIdBinding"),
    savedTestEventId: makeMemoryBinding("ShareBoxsavedTestEventIdBinding"),
    mediaLiveVideoIdLong: makeMemoryBinding("ShareBoxliveVideoIdBinding"),
    pickedMedia: makeMemoryBinding("media-creation-editor-pickedMedia"),
    collaboratorUrns: makeMemoryBinding("ShareBoxcollaborators"),
    paidEndorsement: makeMemoryBinding("ShareBoxbrandPartnerEnable"),
    initialPaidEndorsement: makeMemoryBinding(
      "ShareBoxinitialBrandPartnerEnable",
    ),
  };

  const requestMetadata = {
    $type: "proto.sdui.common.RequestMetadata",
    currentActor: {
      $type: "proto.sdui.bindings.core.Bindable",
      key: {
        key: {
          value: {
            $case: "id",
            id: `identitySwitcherActorContext-${activityUrn}`,
          },
        },
        namespace: "",
      },
      content: {
        $case: "stringBinding",
        stringBinding: {},
      },
    },
  };

  const states = [
    makeMemoryState("ShareBoxeditingPostUrnBinding", "stringValue", activityUrn),
    makeMemoryState(
      "ShareBoxeditingPostNavigableUpdateKeyBinding",
      "stringValue",
      "",
    ),
    makeMemoryState("ShareBoxcollectionRefBinding", "stringValue", "mainFeed"),
    makeMemoryState(
      "ShareBoxrichCommentaryTextMemoryBinding",
      "textModelForWrite",
      {
        text: caption,
        attribute: [],
        $type: "TextModel",
        source: "local",
      },
      { separateListItems: false },
    ),
    makeMemoryState(
      "ShareBoxshareLifeCycleState",
      "stringValue",
      "ShareLifeCycleState_PUBLISHED",
    ),
    makeMemoryState("ShareBoxshareOriginBinding", "stringValue", ""),
    makeMemoryState(
      "ShareBoxselectedVisibilitySettingString",
      "stringValue",
      "Anyone",
    ),
    makeMemoryState("ShareBoxselectedCommentControl", "stringValue", "Anyone"),
    makeMemoryState("ShareBoxselectedGroup", "stringValue", "-1"),
    makeMemoryState(
      "ShareBoxinitialVisibilitySettingString",
      "stringValue",
      "Anyone",
    ),
    makeMemoryState("ShareBoxinitialCommentControl", "stringValue", "Anyone"),
    makeMemoryState("ShareBoxinitialGroup", "stringValue", "-1"),
    makeMemoryState("ShareBoxshareBoxMode", "stringValue", "Edit"),
    makeMemoryState("ShareBoxdetourType", "stringValue", "Text"),
    makeMemoryState("ShareBoxnbaProfileEntityUrnBinding", "stringValue", ""),
    makeMemoryState("ShareBoxmediaUrnBinding", "stringValue", ""),
    makeMemoryState("ShareBoxoriginalMediaUrnBinding", "stringValue", ""),
    makeMemoryState("ShareBoxparentUrnBinding", "stringValue", ""),
    makeMemoryState(
      "ShareBoxshareboxSessionUrn",
      "stringValue",
      process.env.LINKEDIN_SHAREBOX_SESSION_URN ||
        "urn:li:shareboxSession:2ATATEK2TjGE6iNOyq3O+w==",
    ),
    makeMemoryState("ShareBoxautoSaveComposerGeneration", "expression", 1),
    makeMemoryState("ShareBoxsourceReferenceBinding", "stringValue", ""),
    makeMemoryState("ShareBoxonDraftRemovedWorkflowId", "stringValue", ""),
    makeMemoryState(
      "ShareBoxonScheduledPostRemovedWorkflowId",
      "stringValue",
      "",
    ),
    makeMemoryState("ShareBoxselectedActor", "stringValue", "Self"),
    makeMemoryState(
      "media-creation-editor-hasAltTextChanged",
      "booleanValue",
      false,
    ),
    makeMemoryState("ShareBoxtestEventIdBinding", "signedLongValue", {
      type: "bigint",
      value: "0",
    }),
    makeMemoryState("ShareBoxsavedTestEventIdBinding", "signedLongValue", {
      type: "bigint",
      value: "0",
    }),
    makeMemoryState("ShareBoxliveVideoIdBinding", "signedLongValue", {
      type: "bigint",
      value: "0",
    }),
    makeMemoryState("media-creation-editor-pickedMedia", "mediaListValue", {
      $type: "proto.sdui.media.MediaList",
      mediaFiles: [],
    }),
    makeMemoryState("ShareBoxcollaborators", "stringListValue", []),
    makeMemoryState("ShareBoxbrandPartnerEnable", "booleanValue", false),
    makeMemoryState("ShareBoxinitialBrandPartnerEnable", "booleanValue", false),
  ];

  const baseRequestedArguments = {
    $type: "proto.sdui.actions.requests.RequestedArguments",
    requestedStateKeys,
    payload,
    requestMetadata,
  };

  return {
    requestId: updateNormShareRequestId,
    serverRequest: {
      requestId: updateNormShareRequestId,
      requestedArguments: baseRequestedArguments,
    },
    states,
    requestedArguments: {
      ...baseRequestedArguments,
      states,
      screenId: "",
      knownTemplateIds: [],
    },
  };
};

export const reqPostPostCaption = async (
  caption: string,
  activityUrn = postActivityUrn,
) => {
  const linkedinCookie = requireEnv("LINKEDIN_COOKIE");
  const linkedinCsrfToken = requireEnv("LINKEDIN_CSRF_TOKEN");

  const body = buildUpdateNormShareBody(caption, activityUrn);

  const res = await fetch(
    `https://www.linkedin.com/flagship-web/rsc-action/actions/server-request?sduiid=${updateNormShareRequestId}`,
    {
      method: "POST",
      headers: {
        accept: "*/*",
        "accept-language": "en-US,en;q=0.9",
        "content-type": "application/json",
        "csrf-token": linkedinCsrfToken,
        origin: "https://www.linkedin.com",
        priority: "u=1, i",
        referer: "https://www.linkedin.com/sharing/compose",
        "sec-ch-ua": '"Brave";v="159", "Not/A)Brand";v="8", "Chromium";v="159"',
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"Windows"',
        "sec-fetch-dest": "empty",
        "sec-fetch-mode": "cors",
        "sec-fetch-site": "same-origin",
        "sec-gpc": "1",
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36",
        "x-li-anchor-page-key": "d_flagship3_feed_share_v2",
        "x-li-application-version": "0.2.9514",
        "x-li-entity-urn": `urn:li:sduiAction:${updateNormShareRequestId}`,
        "x-li-page-instance":
          "urn:li:page:d_flagship3_feed_share_v2;3TSW2s60SsmpdoS8PRxyCg==",
        "x-li-page-instance-tracking-id": "3TSW2s60SsmpdoS8PRxyCg==",
        "x-li-rsc-stream": "true",
        "x-li-sdui-synced-flags": '{"messengerNile":false}',
        "x-li-track":
          '{"clientVersion":"0.2.9514","mpVersion":"0.2.9514","osName":"web","timezoneOffset":7,"timezone":"Asia/Jakarta","deviceFormFactor":"DESKTOP","mpName":"web","displayDensity":1,"displayWidth":1680,"displayHeight":1050}',
        cookie: linkedinCookie,
      },
      body: JSON.stringify(body),
    },
  );
  return res;
};

export const getPost = async () => {
  const res = await reqGetPostCaption();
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

export const postPost = async (caption: string) => {
  const res = await reqPostPostCaption(caption);
  if (!res.ok) {
    const errText = await res.text();
    const errMsg = `Terjadi Kesalahan: ${errText || res.statusText}`;
    await sendBot(errMsg);
    throw new Error(errMsg);
  }

  log("Berhasil Update Post");
};

export const readData = async () => {
  const file = Bun.file(pathData);

  const contents = (await file.json()) as Awaited<ReturnType<typeof getPost>>;
  return contents;
};
