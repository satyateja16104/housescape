const CONTACT = import.meta.env.VITE_CONTACT_EMAIL

/** Has to stay true: when the app stores or sends something new, it belongs here too. Google's login links to this page. */
export function PrivacyPage() {
  return (
    <main className="page text">
      <h1>Privacy</h1>
      <p>Housescape is a personal project that furnishes Indian flats in 3D. It shows no ads, does not count or follow its visitors, and does not sell data. Last changed on 2 January 2027.</p>

      <section>
        <h2>The short version</h2>
        <ul>
          <li>You can play with the sample home without an account. What you change stays in your browser.</li>
          <li>With an account we keep your homes, designs and requests until you ask us to delete them.</li>
          <li><b>Google’s AI reads your descriptions and floor plans. Google may use them to improve its products, and people at Google may see them.</b> Leave out names, addresses and anything else that is private.</li>
        </ul>
      </section>

      <section>
        <h2>What we keep</h2>
        <ul>
          <li><b>From your Google account:</b> your name, email address, the link to your profile picture, and your Google ID. We use them only to sign you in and to keep your designs apart from those of others. We do not see your password, your mail or anything else in your account.</li>
          <li><b>About your sign-in:</b> when you signed in, your IP address and the type of your browser.</li>
          <li><b>What you make:</b> your homes (rooms and sizes), designs, budgets, cities and the names you give them.</li>
          <li><b>What you ask the AI:</b> your descriptions, chat requests and the answers. They stay when you delete a design, and go when your account is deleted.</li>
          <li><b>Pictures of floor plans:</b> deleted from our database as soon as the AI has read them, or has failed to. Your browser keeps a copy for the correction page until you save the home or sign out.</li>
        </ul>
      </section>

      <section>
        <h2>Who else gets it</h2>
        <ul>
          <li><b>Google Gemini</b> gets your description or chat request, your budget, the rooms and furniture of your home, and the picture of your floor plan. We do not add your name or email address. We use the free plan, for which <a href="https://ai.google.dev/gemini-api/terms#unpaid-services">Google’s terms</a> allow the use described above. We cannot take back what Google has received.</li>
          <li><b>Supabase</b> runs the sign-in and the database, in Mumbai.</li>
          <li><b>Render</b> runs our server, in Singapore, and <b>Cloudflare</b> delivers this website. Like every host, they see the IP addresses of visitors.</li>
          <li><b>Google Fonts</b> delivers the typeface, so Google sees the IP address of your browser.</li>
          <li><b>Anyone with a view-only link that you made</b> sees the name, rooms, furniture, city and cost of that design, but not your budget or who you are. A design made by the AI is named after the first words of your description. You can turn a link off at any time.</li>
        </ul>
      </section>

      <section>
        <h2>In your browser</h2>
        <p>Housescape sets no cookies of its own. It uses the storage of your browser to keep you signed in and to remember the design you are working on. Signing out removes your sign-in, your own home and your requests. Work on the sample flat stays.</p>
      </section>

      <section>
        <h2>Delete or see your data</h2>
        <p>You can delete designs and homes yourself under Saved. To delete your account with everything in it, or to get a copy of your data, write to {CONTACT ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a> : 'the owner of this copy of Housescape'} from the email address you sign in with. We do it within 30 days.</p>
      </section>

      <section>
        <h2>Who can use the AI</h2>
        <p>The rules of Google’s free AI plan only allow it for people of 18 and older, and not for people in the European Economic Area, Switzerland or the United Kingdom. Please do not sign in if that is you. The sample home is open to everyone.</p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>When something here changes, this page and the date at the top change too.</p>
      </section>
    </main>
  )
}
