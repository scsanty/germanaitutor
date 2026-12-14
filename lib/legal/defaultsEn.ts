// The privacy text and Impressum shown until the Owner saves their own (preflight N5). No personal data lives here:
// the Impressum is a placeholder the Owner replaces in Settings. The privacy text describes what the app does.
export const PRIVACY_EN = `# Privacy

This page says what NaDoch! stores about you. The person who runs this installation (the Owner, see the Impressum) is responsible for it.

## What is stored about you

- **Your account:** your name, your email address (used to sign in and for emails such as verification), your sign-in details (a password, or a linked Google account or passkey if the Owner turned those on) and your role.
- **Your learning data:** your profile and settings, your progress, answers and attempts, review schedule, tutoring chat, Freestyle sessions, vocabulary deck, writing and exam results and the certificates you earn.
- **Your AI key:** you add your own key for an AI provider (or a local Ollama address). It is stored encrypted on the server and used only for your requests. What you write or say in an exercise that the AI grades or answers is sent to the provider you chose, under that provider's terms.

## Recordings

Speech recordings and their transcripts are not kept after the session. A safety sweep removes anything left after at most 6 hours. Recordings of a level-exam speaking part are kept up to 48 hours after the exam block ends, while grading can still be retried, and are then removed.

## Your rights

On the Settings page you can download everything stored about you as a zip of JSON files, and delete your account. Deleting it removes your data, your AI keys and your recordings.

Your certificates are deleted with your account, so their public verification links then answer "not found". Shared content you caused, such as listening audio, is not yours and stays.

## Public badge pages

A certificate can be verified by anyone who has its link. That page shows the holder name, the level and the date, nothing else.

## Backups

The Owner makes backups of the whole installation. A backup made before you deleted your account can still contain your data until the Owner removes or replaces it. How long backups are kept is up to the Owner. Backups never contain recordings or sign-in sessions.
`;

export const IMPRESSUM_EN = `# Impressum

**Placeholder.** The person who runs this installation has not entered their legal details yet.

The Owner can enter the name, address and contact details under Settings, Legal texts.
`;
