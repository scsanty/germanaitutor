// The privacy text and Impressum shown until the Owner saves their own (preflight N5). No personal data lives here:
// the Impressum is a placeholder the Owner replaces in Settings. The privacy text describes what the app does.
export const PRIVACY_EN = `# Privacy

This page says what NaDoch! stores about you. The person who runs this installation (the Owner, see the Impressum) is responsible for it.

## What is stored about you

- **Your account:** your name, your email address (used to sign in and for emails such as verification), your sign-in details (a password, or a linked Google account or passkey if the Owner turned those on) and your role.
- **Your sign-in sessions:** for each sign-in, the IP address and the browser (user agent) it came from. They are kept with the session and removed with it when you sign out or the session expires.
- **Your learning data:** your profile and settings, your progress, answers and attempts, review schedule, tutoring chat, Freestyle sessions, vocabulary deck, writing and exam results and the certificates you earn.
- **Your AI key:** you add your own key for an AI provider (or a local Ollama address). It is stored encrypted on the server and used only for your requests. What you write or say in an exercise that the AI grades or answers is sent to the provider you chose, under that provider's terms.

## Recordings

Speech recordings and their transcripts are not kept after the session. A safety sweep removes anything left after at most 6 hours. Recordings of a level-exam speaking part are kept up to 48 hours after the exam block ends, while grading can still be retried, and are then removed.

## Your rights

On the Settings page you can download your account and learning data as a zip of JSON files, and delete your account. Deleting it removes your data, your AI keys and your recordings.

Your certificates are deleted with your account, so their public verification links then answer "not found". Shared content you caused, such as listening audio, is not yours and stays.

## Public badge pages

A certificate can be verified by anyone who has its link. That page shows the holder name, the level and the date, nothing else.

## Backups

There are two kinds of backup.

- **The continuous backup** is a running copy of the database, kept for a week (168 hours). It holds everything the database held during that week, including your account, your learning data, your sign-in sessions (with their IP address and user agent) and transcripts that existed then. After you delete your account, your data can stay in it for up to that week. It does not contain recordings (audio).
- **Manual backups** are files the Owner exports. They hold the accounts and everyone's learning data, but no sign-in sessions and no recordings. A manual backup made before you deleted your account can still contain your data until the Owner deletes it. How long these files are kept is up to the Owner.
`;

export const IMPRESSUM_EN = `# Impressum

**Placeholder.** The person who runs this installation has not entered their legal details yet.

The Owner can enter the name, address and contact details under Settings, Legal texts.
`;
