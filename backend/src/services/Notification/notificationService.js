const { randomUUID } = require("node:crypto");
const notificationModel = require("../../models/Notification/notificationModel");
const { createError, positiveId } = require("../../utils/courseUtils");

const types = new Set(["new_content", "deadline", "result", "moderation", "weekly_test"]);

function textField(value, name, maxLength = Infinity) {
  if (typeof value !== "string" || !value.trim() || value.includes("\0")) {
    throw createError(400, name + " must contain valid text");
  }
  const text = value.trim();
  if (Array.from(text).length > maxLength) {
    throw createError(400, name + " is too long");
  }
  return text;
}

function list(recipientId) {
  return notificationModel.listByRecipient(recipientId);
}

async function createDiscussionNotification(
  client,
  {
    recipientId,
    lesson,
    threadId,
    replyId = null,
    title,
    body,
  }
) {
  const dedupeKey = replyId
    ? `discussion:${lesson.id}:thread:${threadId}:reply:${replyId}`
    : `discussion:${lesson.id}:thread:${threadId}`;

  await notificationModel.insertWithClient(client, {
    recipient_id: recipientId,
    notification_type: "new_content",
    title,
    body,
    dedupe_key: dedupeKey,
    course_id: lesson.course_id,
    lesson_id: lesson.id,
    assessment_id: null,
  });
}

function create(lessonId, discussionId, body, user) {
  const data = postBody(body);

  const parentId =
    discussionId == null
      ? null
      : positiveId(discussionId, "discussion_id");

  return withLesson(
    lessonId,
    user,
    async (client, context, id) => {
      let parent = null;

      // ==========================================================
      // If replying, find and lock the parent discussion
      // ==========================================================
      if (parentId) {
        parent = (
          await visiblePost(
            client,
            id,
            parentId,
            true
          )
        ).post;

        if (parent.parent_id) {
          throw createError(
            400,
            "Only one level of replies is supported"
          );
        }
      }

      // ==========================================================
      // Create the discussion/reply
      // ==========================================================
      const post = await model.insert(
        client,
        id,
        actor.id,
        parentId,
        data.content
      );

      // ==========================================================
      // CASE 1: New top-level discussion
      // Notify course instructor
      // ==========================================================
      if (!parentId) {
        const instructorId =
          context?.lesson?.instructor_id;

        if (
          instructorId &&
          String(instructorId) !== String(actor.id)
        ) {
          await createDiscussionNotification(
            client,
            {
              recipientId:
                instructorId,
              lesson:
                context.lesson,
              threadId:
                post.id,
              title:
                "New discussion",
              body:
                `${actor.full_name} started a new discussion in "${context.lesson.title}".`,
            }
          );
        }
      }

      // ==========================================================
      // CASE 2: Reply
      // Notify the original discussion author
      // ==========================================================
      if (parentId) {
        const discussionAuthorId =
          parent.author_id;

        if (
          discussionAuthorId &&
          String(discussionAuthorId) !==
            String(actor.id)
        ) {
          await createDiscussionNotification(
            client,
            {
              recipientId:
                discussionAuthorId,
              lesson:
                context.lesson,
              threadId:
                parent.id,
              replyId:
                post.id,
              title:
                "New reply",
              body:
                `${actor.full_name} replied to your discussion.`,
            }
          );
        }
      }

      return {
        ...post,
        author_name:
          actor.full_name,
        author_role:
          actor.role,
        reply_count: 0,
      };
    }
  );
}

async function createSystem(data) {
  if (!types.has(data?.notification_type)) {
    throw createError(400, "Invalid notification_type");
  }

  const notification = {
    recipient_id: positiveId(data.recipient_id, "recipient_id"),
    notification_type: data.notification_type,
    title: textField(data.title, "title", 250),
    body: textField(data.body, "body"),
    dedupe_key: textField(
      data.dedupe_key ?? randomUUID(),
      "dedupe_key",
      200
    )
  };

  for (const field of ["course_id", "lesson_id", "assessment_id"]) {
    notification[field] =
      data[field] == null ? null : positiveId(data[field], field);
  }

  const created = await notificationModel.insert(notification);

  if (!created) {
    throw createError(409, "This notification already exists for the recipient");
  }

  return created;
}

async function markAsRead(notificationId, recipientId) {
  const id = positiveId(notificationId, "notification_id");

  const notification =
    await notificationModel.markAsRead(id, recipientId);

  if (!notification) {
    throw createError(404, "Notification not found");
  }

  return notification;
}

async function markAllAsRead(recipientId) {
  return notificationModel.markAllAsRead(recipientId);
}



module.exports = { list, create, createSystem, markAsRead, markAllAsRead, createDiscussionNotification };
