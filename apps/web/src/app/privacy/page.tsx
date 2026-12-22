import Link from "next/link";
import { Contact, GrievanceOfficer, LegalPage } from "@/frontend/components/legal/legal-page";

export const metadata = { title: "Privacy · VASH" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="22 December 2026">
      <p>
        VASH is a free photo design editor run by an individual based in India, who is responsible for your personal data here (the
        &ldquo;Data Fiduciary&rdquo; under India&apos;s Digital Personal Data Protection Act, 2023). This page explains what we collect,
        why, who helps us run VASH, how long we keep it, and how to use your rights. We don&apos;t sell your data, we don&apos;t show
        ads, and we don&apos;t use analytics or tracking scripts.
      </p>

      <h2>What we collect and why</h2>
      <ul>
        <li>
          <strong>Your account:</strong> your email address and name, to sign you in and show your name in the app. If you sign in with
          Google, we receive your name, email address and profile picture link from Google. We never see your Google password.
        </li>
        <li>
          <strong>Your work:</strong> the designs, folders, photos, graphics, video clips, sound files and fonts you create or upload, and your brand kit (saved colours, fonts and
          logo), to save them and show them only to you. For
          each design we keep up to 30 earlier versions so you can restore them. They are deleted when the design is deleted for good, or with your
          account, and they are included when you download your data. Videos you export, with their sound, are recorded in your browser and never sent to us. Sound effects are made in your browser, and stickers are files that come with VASH. Removing a photo&apos;s background also runs in your browser; the cutout is saved to your account as a new photo. Auto captions run in your browser too: the first time, your browser downloads a speech recognition model from VASH, and your clips&apos; sound is never sent to us or anyone else. The captions it writes are saved with the design, like its text. A sound file or font you upload keeps its file name, which the editor shows and your data download includes.
          Your browser also makes a small preview image of each design you save, so your design list can show it.
        </li>
        <li>
          <strong>Designs and photos added without signing in:</strong> kept only in your browser&apos;s storage on your device.
          We don&apos;t receive them. When you sign in or choose Save to account, VASH uploads the photos those designs use, moves
          the designs to your account, and removes photos from the browser that are uploaded and no longer used by a design there.
          Deleting a design doesn&apos;t delete its photos, so they stay in the browser until the next sign-in or Save to account,
          or until you clear its site data. Photos that were never uploaded stay in the browser until then too.
        </li>
        <li>
          <strong>Sign-in sessions:</strong> a record for each device you sign in on, which can include its IP address and browser name,
          to keep you signed in and to spot misuse of your account.
        </li>
        <li>
          <strong>Two-step verification (administrators only):</strong> the key for your authenticator app and your backup codes, both
          stored encrypted, and when each signed-in device last entered a code. Admin tools use this to check it&apos;s really you.
          We also keep a security record each time it&apos;s turned on or off, backup codes are replaced, or a code unlocks admin
          tools, and we email you when it&apos;s turned on or off or the backup codes are replaced.
        </li>
        <li>
          <strong>Abuse limits:</strong> short-lived counters, keyed by account or IP address, that stop too many requests in a short
          time and protect the service from attacks.
        </li>
        <li>
          <strong>Error reports:</strong> when something breaks, a report of the error so we can fix it: the page path, the error
          message, your browser and operating system, and the app&apos;s last few steps before the error. Email addresses, share and invite codes
          and the query part of links are removed before it&apos;s sent. It never includes your photos, designs or cookies.
        </li>
        <li>
          <strong>Reports:</strong> if you report a template, we keep the report and your account id so we can review it.
        </li>
        <li>
          <strong>Comments on shared designs:</strong> the name a visitor types and the text of their comment, shown on the shared
          design to its owner and to anyone with the link. Visitors don&apos;t need an account. If someone reports a comment, we keep
          the report and the comment is hidden from visitors at once.
        </li>
        <li>
          <strong>Editing together:</strong> when an owner makes an invite link and someone joins with it, we keep who can edit the
          design and when they joined. The link itself is stored only as a scrambled code (a hash). While a design is open, we keep
          which page each person has open and when they were last there, so the others can see it. That record is overwritten every
          few seconds and counts as gone after 30 seconds.
        </li>
        <li>
          <strong>Bug reports:</strong> if you use <Link href="/report-a-bug">Report a bug</Link>, we keep what you write, the page you
          came from (without anything after a &ldquo;?&rdquo; and with share codes removed), and the text your browser sends to identify itself (its name and version, and your operating system). If
          you&apos;re signed in, the report is linked to your account so we can email you about it. We don&apos;t keep your IP address with
          it. We use bug reports only to find and fix problems.
        </li>
      </ul>
      <p>
        We use this data only to provide VASH, keep it secure, and meet legal obligations. You give consent when you create an account,
        and you can withdraw it at any time by deleting your account. For visitors in the EU or UK, we rely on the performance of our
        agreement with you (running your account) and our legitimate interest in keeping VASH secure.
      </p>

      <h2>Sign in with Google</h2>
      <p>
        VASH&apos;s use and transfer of information received from Google APIs follows the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>,
        including the Limited Use requirements. We only ask Google for your basic profile and email address, and use them only to sign
        you in.
      </p>

      <h2>Cookies</h2>
      <ul>
        <li>A session cookie that keeps you signed in. It&apos;s required for the app to work.</li>
        <li>A short-lived cookie, only while you sign in with Google, that protects the sign-in from forged requests.</li>
        <li>An appearance cookie, only if you choose Light or Dark in Settings, so the app opens in your chosen theme.</li>
      </ul>
      <p>
        If you make designs or add photos without signing in, they&apos;re kept in this site&apos;s storage in your browser (IndexedDB). That
        storage isn&apos;t a cookie and isn&apos;t sent to us. Your editor preferences (snapping, nudge step, grid and safe area) are kept the same way, in this browser only. There are no advertising or analytics cookies, so there&apos;s no cookie
        banner. Each cookie&apos;s name and how long it lasts are in our <Link href="/cookies">Cookie Policy</Link>.
      </p>

      <h2>Who helps us run VASH</h2>
      <p>These service providers process data for us, only to provide VASH:</p>
      <ul>
        <li>Vercel hosts the website.</li>
        <li>Neon hosts the database with your account and designs, and the photos, graphics, video clips, sound files, fonts and design previews you upload unless a separate file store is set up.</li>
        <li>Supabase stores the photos, graphics, video clips, sound files, fonts and design previews you upload, when it&apos;s set up as that file store.</li>
        <li>Google handles &ldquo;Sign in with Google&rdquo; and sends our sign-in emails.</li>
        <li>Sentry receives the error reports described above.</li>
        <li>GitHub stores encrypted copies of the database, as backups.</li>
        <li>
          Pexels provides the free stock photos in the editor. When you search, our server sends Pexels your search words, never
          your name, email or IP address. Photos you pick are copied into your account like your own uploads.
        </li>
      </ul>
      <p>
        Their servers may be outside India, for example in the United States. We only use providers that protect data with security
        measures and contracts suited to this. We may also disclose data when Indian law requires it, for example to a lawful request
        from a government agency or to CERT-In.
      </p>

      <h2>Who can see your designs</h2>
      <p>
        Your designs, photos, graphics, video clips, sound files and fonts are private to your account. Uploaded files and design previews are kept in private storage and are only shown to you
        through links that expire within an hour. A design becomes public only if you choose to publish it as a template.
        Publishing copies its photos and preview into public storage, where anyone with the link can see them. Comments left on a shared design are shown to its owner and to anyone with the link.
      </p>
      <p>
        If you invite people to edit a design, they can see and change every page of it and its version history, and see the photos, graphics, video clips and sound files in
        it. Everyone editing a design sees the names of the others and which page each of them has open. Nobody sees another
        person&apos;s email address, other designs or other photos. Photos and clips an editor adds to your design are shown to you, the other
        editors and anyone with a share link to the design, until that editor leaves or you remove them.
      </p>

      <h2>AI assistants you connect</h2>
      <p>
        In Settings you can create a connection for an AI assistant you run yourself, such as Claude Code. We store the connection&apos;s
        name, a short part of its token, the access you gave it, and when it was created, last used and disconnected. We store only a
        hash of the token, so we can&apos;t show it again.
      </p>
      <p>
        A connection can list and read your designs: their titles, sizes, text, layer names and the ids of your photos. A connection
        with edit access can also add or change text and place your photos in a design. It never receives your photo files or their
        links, and VASH doesn&apos;t send your data to any AI provider. What the assistant&apos;s own provider does with what the assistant
        reads is governed by that provider&apos;s terms and privacy policy. A connection stops working when you disconnect it or after
        180 days.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Your account, designs, photos, graphics, video clips, sound files and fonts: until you delete them or your account.</li>
        <li>
          A design you delete stays in your Trash for 30 days so you can restore it, then the next daily cleanup deletes it for good. You can delete it
          for good sooner. While it&apos;s in Trash, its share links and the editors you invited can&apos;t open it.
        </li>
        <li>Comments on shared designs: until the owner deletes them, or the design or the account is deleted.</li>
        <li>
          Who can edit a design: until the editor leaves, the owner removes them, or the design or either account is deleted. Invite
          links: until the design is deleted (a turned-off link stops working at once).
        </li>
        <li>Which page someone has open: overwritten every few seconds while they edit, and ignored after 30 seconds.</li>
        <li>Sign-in sessions: until you sign out (Settings lists your devices and can sign any of them out), or 30 days without use.</li>
        <li>Two-step verification key and backup codes: until you turn it off or delete your account.</li>
        <li>
          Security records of administrator actions (two-step verification changes and unlocks, moderation decisions): kept
          permanently, as a record of who did what. They hold an internal account id and the time, not your name or email.
        </li>
        <li>Abuse-limit counters: up to two days.</li>
        <li>Error reports: up to 90 days, then Sentry deletes them.</li>
        <li>Bug reports: 180 days, or until you delete your account if that&apos;s sooner.</li>
        <li>Encrypted database backups: 7 days.</li>
        <li>
          After you delete your account: your data is removed at once and photo, video and sound files are deleted from storage shortly after. We keep a
          single record that an account with a given internal id was deleted, with no name or email, to show we acted on the request.
        </li>
        <li>Our providers&apos; backups and logs may hold copies for a short time before they expire under their own policies.</li>
      </ul>

      <h2>How we protect it</h2>
      <p>
        Everything is sent over HTTPS and stored with our providers&apos; encryption. Each account can only reach its own data and the designs it was invited to edit, photos, graphics, video clips and sound files are
        checked to be real images, MP4 or WebM videos, or MP3, M4A, WAV or Ogg sound files, or TTF, OTF or WOFF2 fonts, before they&apos;re accepted, requests are rate-limited, and admin tools need two-step verification. If a breach of personal data happens, we
        will inform the people affected and report it to the Data Protection Board of India and to CERT-In as the law requires.
      </p>

      <h2>Your rights</h2>
      <ul>
        <li>
          <strong>See and download your data:</strong> in <Link href="/settings">Settings</Link>, &ldquo;Download my data&rdquo;.
        </li>
        <li>
          <strong>Correct it:</strong> change your name in <Link href="/settings">Settings</Link>, or ask us to correct anything else.
        </li>
        <li>
          <strong>Delete it and withdraw consent:</strong> &ldquo;Delete my account&rdquo; in <Link href="/settings">Settings</Link>.
        </li>
        <li>
          <strong>Nominate someone</strong> to exercise these rights for you if you die or become unable to, by writing to us.
        </li>
        <li>
          <strong>Complain:</strong> to our Grievance Officer (below). If you&apos;re not satisfied, you can complain to the Data Protection
          Board of India. Visitors in the EU or UK can also object to or restrict processing and complain to their data protection
          authority.
        </li>
      </ul>
      <p>We answer requests within 30 days.</p>
      <Contact before="For any request or question about your data, email" />

      <h2>Children</h2>
      <p>VASH is only for people aged 18 or over. If we learn that a child&apos;s data was collected, we delete it.</p>

      <h2>Changes</h2>
      <p>
        If we change how we handle your data, we&apos;ll update this page and the date at the top, and tell you by email about significant
        changes before they take effect. See also our <Link href="/terms">Terms</Link>.
      </p>

      <GrievanceOfficer />
    </LegalPage>
  );
}
