import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import { getPost, log, pathData, postPost, readData } from "./helpers";

dayjs.extend(utc);
dayjs.extend(timezone);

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
${numImpressions} impression${numImpressions > 1 ? "s" : ""}, and
19 Juta lapangan kerja

last Updated: ${updatedAt}

will be updated at every 15 minutes only if theres a changes in likes, comments, or impressions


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
