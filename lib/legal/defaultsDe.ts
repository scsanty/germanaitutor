// Deutsche Fassung der Standardtexte (siehe defaultsEn.ts). Keine personenbezogenen Daten im Repository (N5).
export const PRIVACY_DE = `# Datenschutz

Diese Seite beschreibt, was NaDoch! über dich speichert. Verantwortlich ist die Person, die diese Installation betreibt (der Owner, siehe Impressum).

## Was über dich gespeichert wird

- **Dein Konto:** dein Name, deine E-Mail-Adresse (für die Anmeldung und für E-Mails wie die Bestätigung), deine Anmeldedaten (ein Passwort oder ein verknüpftes Google-Konto bzw. ein Passkey, falls der Owner das eingeschaltet hat) und deine Rolle.
- **Deine Anmelde-Sitzungen:** zu jeder Anmeldung die IP-Adresse und der Browser (User-Agent), von dem sie kam. Sie werden mit der Sitzung gespeichert und mit ihr gelöscht, wenn du dich abmeldest oder die Sitzung abläuft.
- **Deine Lerndaten:** dein Profil und deine Einstellungen, dein Fortschritt, Antworten und Versuche, der Wiederholungsplan, der Tutor-Chat, Freestyle-Sitzungen, dein Vokabelstapel, Schreib- und Prüfungsergebnisse und die Zertifikate, die du erwirbst.
- **Dein KI-Schlüssel:** du hinterlegst deinen eigenen Schlüssel für einen KI-Anbieter (oder eine lokale Ollama-Adresse). Er wird verschlüsselt auf dem Server gespeichert und nur für deine Anfragen genutzt. Was du in einer Übung schreibst oder sagst, die die KI bewertet oder beantwortet, geht an den von dir gewählten Anbieter, nach dessen Bedingungen.

## Aufnahmen

Sprachaufnahmen und ihre Transkripte werden nach der Sitzung nicht aufbewahrt. Eine Sicherheitsbereinigung entfernt Übriggebliebenes nach spätestens 6 Stunden. Aufnahmen eines mündlichen Prüfungsteils werden bis zu 48 Stunden nach dem Ende des Prüfungsblocks aufbewahrt, solange die Bewertung noch wiederholt werden kann, und danach gelöscht.

## Deine Rechte

Auf der Seite Einstellungen kannst du deine Konto- und Lerndaten als Zip mit JSON-Dateien herunterladen und dein Konto löschen. Dabei werden deine Daten, deine KI-Schlüssel und deine Aufnahmen gelöscht.

Deine Zertifikate werden mit deinem Konto gelöscht; ihre öffentlichen Prüflinks melden danach „nicht gefunden“. Geteilte Inhalte, die du ausgelöst hast, etwa Hörtexte als Audio, gehören nicht dir und bleiben.

## Öffentliche Badge-Seiten

Ein Zertifikat kann von allen geprüft werden, die den Link haben. Die Seite zeigt den Namen der Inhaberin bzw. des Inhabers, das Niveau und das Datum, sonst nichts.

## Sicherungen

Es gibt zwei Arten von Sicherungen.

- **Die laufende Sicherung** ist eine fortlaufende Kopie der Datenbank und wird eine Woche (168 Stunden) aufbewahrt. Sie enthält alles, was in dieser Woche in der Datenbank war, auch dein Konto, deine Lerndaten, deine Anmelde-Sitzungen (mit IP-Adresse und User-Agent) und Transkripte, die es damals gab. Nach der Löschung deines Kontos können deine Daten bis zu dieser Woche darin bleiben. Aufnahmen (Audio) enthält sie nicht.
- **Manuelle Sicherungen** sind Dateien, die der Owner exportiert. Sie enthalten die Konten und die Lerndaten aller, aber keine Anmelde-Sitzungen und keine Aufnahmen. Eine manuelle Sicherung, die vor der Löschung deines Kontos entstand, kann deine Daten noch enthalten, bis der Owner sie löscht. Wie lange diese Dateien aufbewahrt werden, entscheidet der Owner.
`;

export const IMPRESSUM_DE = `# Impressum

**Platzhalter.** Die Person, die diese Installation betreibt, hat ihre Angaben noch nicht eingetragen.

Der Owner kann Name, Anschrift und Kontakt unter Einstellungen, Rechtstexte eintragen.
`;
