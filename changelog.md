# Change Log

All notable changes to this module will be documented in this file.

## Updates

### Unreleased

**Fixed**
- Fixed: Installing several items or spells with "Download only" no longer adds them to your world.
- Fixed: Reinstalling an item or spell now updates your copy in the world instead of adding a second one, and tells you when a renamed copy was left as it is.
- Fixed: Reinstalling an item or spell that got a new name or picture no longer leaves the old version next to it in the Beneos compendium.
- Fixed: Usage statistics no longer include the names of your non-player characters.
- Fixed: When Beneos Cloud cannot deliver a creature, item, spell or creature PDF right now, you now see a clear message instead of a generic error.
- Fixed: The Beneos Cloud catalog no longer shows an outdated list of your assets after logging in, reconnecting or disconnecting.
- Fixed: If your world loses its connection to your Beneos Cloud account during a session, you are now told right away instead of seeing repeated import errors.
- Fixed: Starting a world in streaming mode no longer signs you out of Beneos Cloud by mistake while your world is still linked to your account.
- Fixed: After you sign in to Beneos Cloud during a session, a world with streaming turned on now streams maps right away instead of after the next reload.
- Fixed: Deleting a roll table in the asset repair window now shows a proper confirmation message instead of a raw text key.
- Fixed: The Creature Codex no longer shows the same spell twice, and no longer lists spells that the casting ability keeps out of the spellbook.
- Fixed: Installing from Beneos Cloud no longer hangs when the server stops answering, and it now tells you when images of an asset could not be downloaded.
- Fixed: Signing in to Beneos Cloud with an email that is not confirmed for your account no longer reads "Invalid or expired code". You are told that a code went to your account email, and you can enter that email and the code right away.
- Fixed: Keeping a map offline now reports an error when the world's list of offline maps could not be saved, instead of claiming the map is available offline.
- Fixed: On scenes with several levels, the notice that a map is not part of your access now also appears when that map sits on a level other than the first.
- Fixed: Maps are no longer dropped from offline storage when the world's list of offline maps cannot be saved.
- Fixed: Removing a map from offline use now tells you when the change could not be saved, and the map stays available offline.
- Fixed: Uninstalling a release or letting the offline store expire no longer loses track of offline maps when saving fails; the next world start tries again.
- Fixed: Keeping a map offline now reports failure when the world cannot save it, instead of reporting success while the map's symbols and creatures stayed unprotected.
- Fixed: After a short Beneos Cloud outage at world start, the module signs in again by itself once the cloud is back.
- Fixed: An install during a short Beneos Cloud outage now says the cloud is briefly unavailable instead of reporting an import error.
- Fixed: Reinstalling a creature no longer creates a duplicate when its old copy could not be removed.
- Fixed: Usage statistics no longer include character names from game systems that call player characters "hero" or "pc".
- Fixed: Error messages and the names of copied creatures now appear in your Foundry language.

### 14.5.0-beta.13 # 2026-12-05

Everything from the customer line up to 14.4.14 is now in the beta.

**New**
- New: The Game Settings entry Beneos: Switch World to Streaming moves the Beneos creatures and maps installed in an existing world to streaming without deleting any file, and you can switch back in the same window.

**Changed**
- Changed: Once the matching Beneos Cloud update is live, signing in with an email code always sends the code first and offers to create a Beneos account with that same code if you have none yet.
- Changed: The code dialog shows the address the code was sent to, with a Change email button, so you can spot a typo right away.
- Changed: The unused password sign-in has been removed.
- Changed: A Warlock without another spellcasting class no longer gets the Pact Magic question, and Beneos spells go straight to the pact slots.
- Changed: Opening a world no longer waits while the module cleans up stored streaming addresses. The cleanup continues in the background until it is done.
- Changed: When you keep a map offline, the creatures placed on it come along. The offline preview lists their size separately, and they do not count toward your offline storage.

**Fixed**
- Fixed: Answering No to the Pact Magic question on a Warlock with another spellcasting class now keeps the spell on your regular spell slots.
- Fixed: Sound and image files that Monk's Active Tiles and Pin Cushion play from Beneos streaming are now saved in your scenes, tiles and notes without your stream key.
- Fixed: When Beneos Cloud withholds the stream key because this world's Foundry ID is no longer linked to your account, the module now asks you to sign in again.
- Fixed: Worlds that installed streamed creatures before mid November no longer keep your stream key in their creature list, so it stays out of world exports.
- Fixed: When the code could not be sent, the message now says so and asks you to try again instead of asking you to check your credentials.
- Fixed: On Foundry v13, required modules such as Monk's Active Tiles now install in a version that works with your Foundry version.
- Fixed: Portraits of unlinked tokens and of opened compendium entries no longer turn into an empty placeholder after a while.
- Fixed: Saving a sheet after the streaming address changed no longer stores the old address together with your stream key.

### 14.4.14 # unreleased

**Fixes**
- Fixed: Beneos Cloud requests now carry your world ID inside the request instead of the web address, which keeps it out of server logs.
- Fixed: Map notes linked to the Beneos documentation no longer show the hidden link code in their label.
- Fixed: Loading a world no longer writes a compatibility warning from the Beneos module to the browser console.
- Fixed: On Foundry V14, repairing or removing a missing map file now also reaches the scene background and foreground.
- Fixed: On Foundry V14, the missing files list now calls a scene's background "Scene background" instead of "Underground background".
- Fixed: On Foundry V14, the check for missing files now covers the map on every level of a scene.
- Fixed: On Foundry V14, repairing missing file paths now reaches the map on every level of a scene.
- Fixed: On Foundry V14, the switch between animated and still maps now changes the map on every level of a scene.
- Fixed: On Foundry V14, the missing files list now names the level a missing map belongs to.
- Fixed: Names with special characters now show correctly in the confirmation questions of the repair dialog.
- Fixed: The repair dialog no longer reports success when a change did not take effect.
- Fixed: The animated or still map switch now tells you when it fails or only partly works.
- Fixed: When the animated or still map switch fails halfway, the map now goes back to how it was before.
- Fixed: Removing a missing file from a journal page's text now removes only that file, so the rest of the page stays as you wrote it.
- Fixed: Removing a missing picture from an image journal page now keeps the page.
- Fixed: A token, map note or roll table result with a missing icon now gets a placeholder icon in the repair dialog instead of being deleted.
- Fixed: The repair dialog no longer overwrites a picture you replaced by hand while the dialog was open.
- Fixed: A file that is missing several times on the same journal page now appears only once in the missing files list.
- Fixed: "Delete Actor" in the repair dialog now works for a missing icon on an effect of an item.
- Fixed: For an effect inside a copied actor, the repair dialog now acts on the right copy.
- Fixed: The repair dialog can now reset a missing roll table picture.
- Fixed: The repair dialog now checks pictures and videos in journal pages by the file they actually show.
- Fixed: Repairing missing file paths now also fixes pictures and videos in Markdown journal pages, including reference-style images.
- Fixed: Repairing missing file paths now counts a page as repaired only when the change took effect.
- Fixed: Removing a missing file from a Markdown journal page now also works for reference-style images.
- Fixed: Removing a reference-style image from a Markdown journal page no longer leaves its link line visible on the page.
- Fixed: After importing a scene pack, the check for missing files now also covers roll table pictures.
- Fixed: A scene of your own that shares its ID with a Beneos scene is no longer overwritten or deleted unless you confirm it.

**Changed**
- Changed: Item card frames now match the new card format, so new item cards fill them exactly.
- Changed: Scene renames in future releases now reach you when you update a battlemap that you installed or updated with this version, unless you renamed the scene yourself.
- Changed: After an update, the install window now names the scenes that the release no longer contains.
- Changed: When an update or uninstall finds a scene that shares its ID with a Beneos scene but may be your own, the module now asks you first whether to overwrite or delete it.

### 14.4.13 # 2026-11-26

**Fixes**
- Fixed: Large battlemap installs no longer lose files when the server is busy or the download runs for a long time, so every map arrives complete.
- Fixed: If an earlier install left files missing, the next install of the same map now fetches them, also on The Forge.
- Fixed: While Beneos Cloud is busy, the install status line now shows that the install is waiting, so you know it has not stalled.
- Fixed: After a successful retry from the install report, the release card now shows the map as installed.
- Fixed: When Foundry does not let the module write the map files, the map is no longer counted as installed and the Getting Started tour no longer starts.
- Fixed: When a teleporter installs the map it leads to while the Beneos Cloud window is open, that open window now shows the new install right away.
- Fixed: When your disk is too full to read a downloaded battlemap, the install report now says so and tells you to free up space.
- Fixed: The install report on The Forge no longer promises that every HD file fits your plan's per-file limit.
- Fixed: In worlds that installed a battlemap before it was renumbered, uninstalling other battlemaps frees their files again.
- Fixed: Updates of a renumbered battlemap now also reach scenes you renamed yourself.
- Fixed: Installing several creatures, items or spells in a row, or right after the world loads, now works without locked compendium errors.
- Fixed: The check of your installed assets after loading a world now runs to the end.
- Fixed: The Beneos compendiums are locked again after every install.
- Fixed: Removing a creature or cleaning up orphaned entries now tells you when it has to wait for an install or an open dialog.
- Fixed: Clicking Remove twice no longer reports a failure.
- Fixed: Signing in to Beneos Cloud now keeps your email address and sign-in code out of server logs.
- Fixed: When a correct sign-in code cannot connect the world to your account, the module now says so and asks you to request a new code.
- Fixed: When Beneos Cloud no longer recognises a world's sign-in, the GM now gets one clear notice to sign in again, with or without a linked Patreon account.
- Fixed: When a world gets linked to a different Beneos account, for example in a copied world, the GM now gets a one-time notice and can switch back with Disconnect and a new sign-in.
- Fixed: The Origin filter in the Beneos Cloud library now lists every origin once and shows exactly its items.
- Fixed: Newly installed loot of one origin now lands in a single compendium folder.
- Fixed: The item details now show the origin emblem in its origin colour for every origin, also offline.
- Fixed: In a narrow Beneos Cloud window the library now shows one column of complete result cards, with the filters folded behind a "Filters" button that counts the active filters.
- Fixed: In a narrow Beneos Cloud window the "Filters" button now stays in place while you scroll through the filters.
- Fixed: In the Beneos Cloud library the filter dropdowns, the search field and the source checkboxes now show a gold focus ring, so you always see where keyboard input goes.
- Fixed: The loot mechanics buttons in the Beneos Cloud library now have a clearly visible edge.
- Fixed: Dropping a Beneos Cloud spell onto a Warlock now asks the Pact Magic question only once.
- Fixed: Several settings, the Beneos Cloud status bar, the black canvas notice and the install messages now appear in your language instead of English.
- Fixed: The tour, the Beneos Cloud window and the shop no longer describe Moulinette or controls that have since changed, in every language.
- Fixed: French now addresses you informally throughout, like the tour, the Item Codex and the wiki.
- Fixed: Czech and European Portuguese now address you informally throughout, like the tour and the rest of the module.
- Fixed: The German journal pin setting now addresses you informally like the rest of the module.
- Fixed: Japanese texts now use Japanese punctuation throughout.
- Fixed: Messages in German, French, Spanish, Italian, Polish, Portuguese and Catalan now show their accented letters.
- Fixed: Two tour pages about the documentation and the Beneos Cloud now read the same in every language.
- Fixed: The Awoken origin rules no longer misspell "becomes".
- Fixed: Pathfinder 2e spells now keep their range in the spell sheet and in chat cards while Beneos is active (thanks to Smeepo, #339).
- Fixed: The Close button of the update notice is now readable in every game system, not only on hover.

### 14.5.0-beta.12 # 2026-11-25

**Changed**
- Changed: Creature installs now fetch each picture on its own instead of
  inside one large download, so creatures with many variants install more
  reliably on slow connections.

**Fixed**
- Fixed: Installing several assets in a row, or while the world is still
  checking its installed assets after loading, no longer fails with locked or
  missing compendium errors.

### 14.5.0-beta.11 # 2026-11-14

**New**
- New: Creature journal pictures now stream like the token art. Until a
  picture is available in the stream, the local copy keeps being used.
- New: Item and spell cards can show their art from the stream as well.
- New: The compendium search has its own switch and starts switched off.
- New: A video that is not unlocked for you now says so once per release
  instead of failing silently.

**Changed**
- Changed: Your stream key no longer appears in the browser console.
- Changed: Stored addresses in your world no longer carry your stream key for
  journal pictures, creature pictures and item pictures.
- Changed: The pass that moves your world to a new stream key now runs next
  to your game and only once per world at a time.
- Changed: Without a connection, the stream switches of a creature are shown
  as locked instead of looking active.
- Changed: The installer reads content addresses directly, which makes large
  installs lighter.
- Changed: The filter lists in the search window are sorted in their natural
  order again.

**Fixed**
- Fixed: The Beneos panel on the item sheet shows again.
- Fixed: Several texts gave the wrong duration or price of an outage; they now
  say it correctly in every language.

### 14.4.12 # 2026-11-08

**Fixes**
- Fixed: The Item Radar now uses the ranges from the Origin rules: 1, 5 and 10 miles for one, two and three or more attuned items. It used 1, 3 and 5 before, so players did not sense items between 5 and 10 miles. The distance texts in the chat whisper and on the compass now say the same numbers. Pings already placed in your world may now be sensed by more players.
- Fixed: With Monk's Enhanced Journal active on Foundry V14, creatures, items and spells from Beneos Cloud never arrived in the compendium, although the install counter finished. Installing now works with that module active.

**Changes**
- Every Beneos window has a new look with a warm bone palette, new fonts and square corners.
- Battlemap videos now get sharper the closer you zoom in, for GM and players alike.
- The Beneos Cloud window opens in list view and shows less text on its result cards.
- Installed creatures get icon buttons for Codex, Update and a trash can that removes the creature from your world.
- The module settings now start with the Setup Tour and a shorter account row.
- The Creature Drawer tab steps back behind the map while you do not use it.
- The Item Radar in Game Control now simply says it is a feature of Beneos Creatures, Spells & Loot, with a link to join on Patreon.

### 14.5.0-beta.10 # 2026-11-06

**New**
- New: Battlemap videos get sharper the closer you zoom in. Zoomed out nothing
  changes; from about 25 grid squares across the screen the sharpening starts
  and reaches its full strength at about 7. It works on the scene background
  and on video tiles, for the GM and for players, and is off in performance
  mode. A client setting turns it off.

**Changed**
- Changed: When an installation fails, the module now says so and names the
  content that failed. Before, an install started from a button could fail
  without a single message.
- Changed: After your stream key changes, the module now follows that change
  into the creature compendiums as well, not only into the world. Creature
  pictures used to keep pointing at the old key, which showed them as empty.
- Changed: A world that holds creatures but no maps is now reached by that
  same pass. It used to stop early and leave every creature on the old key.
- Changed: The repair window now also lists a picture a creature in a
  compendium points at. Such a place is shown without repair buttons,
  because a compendium document is not repaired from there.
- Changed: The Creature Drawer tab steps back behind the map while you do not
  use it, and the open drawer now lies above the Beneos window.
- Changed: The Item Radar in Game Control now simply says it is a feature of
  Beneos Creatures, Spells & Loot, with the link to join on Patreon. The
  tooltips of the Codex and Game Control buttons are shorter.

### 14.5.0-beta.9 # 2026-11-06

**Changed**
- Changed: When keeping a map offline fails, the message now says why. Running
  out of browser storage is the one cause you can fix yourself, so it gets its
  own wording and tells you to free up disk space. A missing entitlement gets
  its own wording too. Everything else keeps the message you saw before.

### 14.5.0-beta.7 # 2026-10-29

Everything from the customer line up to 14.4.11 is now in the beta, 36 commits.
Among them the V14 token update that failed with "system: may not be undefined",
the footer that keeps to one line, the country question after a world start and
Russian as a fourteenth language.

**New**
- New: The explanation you see once per world now leads with what streaming
  gives you: your maps stay online, only the pictures land on your disk, and
  your players load the video from our servers instead of through your
  connection. It also says where to read more.
- New: The storage bar in the map list is now a button. Click it to read what
  streaming is, what the bar measures and why most groups never need offline
  storage at all.
- New: Scenes keep their still pictures on your disk, so a map still draws when
  the connection drops. Costs about two percent of a release.

### 14.5.0-beta.6 # 2026-09-16

Everything from the customer line up to 14.4.10 is now in the beta. Until this
build the beta was missing 42 commits, among them a failed update that could
delete every item of a document, the resolution of the thirteen renamed
releases, and the Forge upload limit being read instead of guessed. A tester
would have been running something worse than their normal module.

**New**
- New: Map installs now only bring the Beneos creatures that were actually
  assigned to a free token in the Creature Drawer. Every other suggestion is
  left alone.
- New: Journal pins switch themselves back on when you open a Beneos map in a
  world that had them off. A checkbox in the module settings turns this off.

### 14.4.11 # 2026-10-26

**Fixes**
- Fixed: On Foundry V14, updating a map with tokens linked to a character failed with "system: may not be undefined" and left the scene half updated (seen on the Curse of Strahd Landing Page and the Vallaki maps). Run the update again after installing this version.

**Changes**
- The footer of the Beneos Cloud window now stays on one line down to much narrower window sizes. Discord, Webshop and Patreon first show only their icon, and on very narrow windows every footer button does. Hover a button to see its name.
- The connection badge in the footer no longer shows a crown, and its corners now match the buttons next to it.
- Removed the outdated hint on the Maps tab that said battlemaps are delivered through Moulinette.
- Items can now be filtered by class in the Beneos Cloud window. The filter appears once the catalog lists classes for items, so far only for a few recent ones.
- About a week after you connect a world to your Beneos account, the module asks which country you are playing from. It helps us measure how fast downloads reach you and where we need more download servers. Closing the window pauses the question for a week; it stops once you answer or choose "Don't ask again".
- Signing in with an email we don't know no longer creates a new account right away. The module first asks whether you really want a new account, and "Check email" takes you back with the address filled in. A typo used to land you in a second, empty account where none of your Patreon or shop content showed up.
- Russian is now a supported language.
- The automatic death icon setting now offers four choices: off, Beneos creatures only, all NPCs, or all NPCs and player characters. Your previous choice carries over. The icon needs the Token Magic FX module, which is now recommended on install, and the module tells you when it is missing. Filters you put on your own tokens stay in place when a token drops to 0 HP and comes back.

### 14.4.10 # 2026-09-10

**Fixes**
- Fixed: On Foundry V14, a few maps installed out of alignment: the map image sat next to its own walls, doors and overlays, always by the same distance and always on the same maps. It affects only maps whose background was nudged by hand during authoring, which is why it looked random, and only on V14. Reinstall an affected release once and it lines up again.
- Fixed: On Foundry V14, maps that we ship with fog of war switched off arrived with it switched on. This hit most cutscene and overview scenes, where a fog layer over the artwork is simply wrong. Newly installed scenes now keep the setting they were authored with.
- Fixed: On Foundry V14, creatures could arrive without their special senses. Blindsight, tremorsense and the like were dropped during install, so the creature behaved as if it had none. This affected creatures installed with a map pack as well as creatures installed on their own.
- Fixed: On Foundry V14, a measured template saved on one of our maps was lost on install. It now comes across as the region Foundry V14 uses in its place.
- Fixed: On Foundry V14, two more scene settings were lost on install: the height at which a roof or upper layer sits, and the fog overlay image. Both are carried over again.
- Fixed: When an install could not start, the message said Beneos Cloud was unreachable, even while the cloud was answering normally. It now names the actual reason: not signed in, the release list did not load, or this map has no installable release behind it.
- Fixed: The NEW section on the home page could show the wrong thing entirely. It picked whatever carried the highest release number, and a single stray catalogue entry with an out-of-range number was enough to take the badge away from an entire wave of genuinely new maps. It now goes by publication date and skips entries the catalogue itself marks as unfinished, so NEW means what it says.
- Fixed: In the Creature Codex, the ability cards of our newest creatures now show the hand-written Beneos note again instead of the raw rules text, so you can tell at a glance what an ability is actually for at the table.
- Fixed: A free creature could show a lock in the Creature Codex even though the server hands it out to everyone.

### 14.4.9 # 2026-09-10

**Fixes**
- Fixed: While the search catalog was unreachable, the Refresh and Settings buttons at the bottom of the Beneos window could not be clicked at all.
- Fixed: Updating a creature you already had in your world could stop halfway through. 
- Fixed: Closing a world, or switching to another browser tab, could produce a error message
- Added: When Foundry cannot draw the canvas at all and every map stays black, Beneos now formulate a more readable message.
- Fixed: On The Forge, a single large file could fail to install while everything else went through, and the report called it "unknown" and offered a retry that could never succeed, Beneos now formulate a more readable message.

### 14.4.8 # 2026-09-01

**Fixes**
- Fixed: An install could stop with "Package not found" for a release that is on the server, entitled, and perfectly fine. 
- Fixed: The cloud window could go completely empty when the search catalog could not be refreshed. 
- Fixed: A world could lock itself out of its own creatures.
- Fixed: On a self-hosted server behind a reverse proxy, an install could stop with "Some files could not be installed" and name no cause at all. The server was rejecting the upload because the file was too large for it (HTTP 413) and the module never got to see that answer. The report now names the cause and the setting to change, the install stops before the download instead of after it, and it no longer offers a retry that cannot succeed. 
- Fixed: A creature in a scene's creature drawer could show an empty dark disc instead of its artwork when the local token art failed to load.
- Fixed: When the drawer did fall back to another image, it used the embedded preview at 64 pixels even though a 400-pixel thumbnail was sitting right next to it, so the picture looked mushy. The sharper source is used first now.

**Improved**
- Improved: When an install stops before it starts, the message now describes the cause it actually found.
- Improved: The two place buttons in a scene's creature drawer are hidden when there is nothing for them to place, instead of sitting there greyed out and unresponsive.
- Improved: A missing package is now reported as what it is instead of as "unknown". The failure report tells you the cause, and our own alerting reacts to three of them instead of waiting for a pile.

**Privacy**
- Changed: When an install fails and you send a report, a scene name from your own world can no longer travel with the report since it is not needed.

### 14.5.0-beta.5 # 2026-09-01

Twenty commits since beta.4. The version had not moved in any of them, so no
tester would have been offered an update; that is what this bump is for.

**Fixed, offline storage**
- Fixed: A map you took offline could be refused without a connection. The
  directory of shared files and the browser's storage could drift apart, and
  nothing reconciled them. The world start now checks in both directions.
- Fixed: The marker symbols of a scene were in no store at all. Seven of a
  scene's twelve gate addresses were unknown to both the offline promise and
  the scene guard, so an offline map was never complete. Measured: 25 console
  errors on a drawn scene, now zero.
- Fixed: Shared files whose maps had all been released kept their permanent
  stamp and counted against the quota forever.
- Fixed: Making room deleted the whole store when the throwaway files were not
  enough to cover the request, instead of leaving it alone.
- Fixed: A browser that refuses its own storage is now reported once, with a
  dedicated empty text in the offline tab, instead of silently holding nothing.

**Fixed, connection**
- Fixed: The connection watcher could not reach the offline state during play,
  so the scene guard never engaged. A scene that could not load was drawn blind
  instead of refused with a plain-language notice.
- Fixed: The health probe answered itself out of the module's own store, which
  is why the watcher never saw an outage.

**Improved**
- Improved: Expiry warnings now start at half the term and are capped at two.
  A group that plays every other week previously saw no warning at all and lost
  its offline maps without notice.
- Improved: A loyalty reward you are not entitled to now carries a badge and a
  tooltip on its card, before you click it. The card stays clickable; the
  refusal explains what is missing.
- Improved: Release numbers no longer clutter the card caption.
- Improved: The offline tab lists what is actually offline and says so when
  nothing is.


### 14.4.7 # 2026-08-24

**Improved**
- Improved: A Beneos creature that replaces a free one on a map now keeps that creature's name, nameplate setting and disposition.
- Improved: When an install cannot finish, the report now names the one cause it can be certain of: a file that uploaded successfully but that your own server will not hand back. That case used to be filed as "unknown", so the report said nothing about the one failure whose cause is known.

**Changed**
- Changed: The module now tells Beneos which part of the interface a download came from: a map install, a scene's creature drawer, or a search you ran yourself. Everything from a single click is grouped as one action, so installing a whole backlog on day one is no longer counted the same way as picking creatures one at a time over weeks. No new information about you is collected, and where the surface is not known the module says so rather than guessing.

**Fixes**
- Fixed: A creature placed that way dropped out of later updates. Re-installing it refreshed every other token but skipped the renamed one, leaving it with the old token and the old statblock. The module now tells its own renaming apart from yours: it refreshes the token and leaves the name alone, while a creature you renamed yourself stays untouched as before.
- Fixed: Installing a single map out of a bundle always failed with "This bundle release could not be resolved".
- Fixed: A scene's creature drawer offered creatures you have no claim to, such as a monthly loyalty reward from a month you were not a supporter.
- Fixed: Spell and item cards could show a missing image. The module built the path to the front and back of a card from a misspelled name, so both sides sometimes pointed at files that do not exist.
- Fixed: Some spells and abilities on a Beneos creature used icons from a wrong location, which showed up as a blank icon on the sheet. They now use the module's own icon set.
- Fixed: Installing a creature could report an aspect as missing when the creature was complete. 

### 14.4.6 # 2026-08-07

**New**
- New: The what's-new window now shows everything Beneos has released, not only what your account can reach. Entries you do not hold yet carry a lock and their group offers the way in: the matching Patreon campaign, or a sign-in when the world has no account. Supporters of one campaign no longer miss what the other one published, and a world without an account sees the window at all. The celebration stays reserved for what is actually yours.

**Fixes**
- Fixed: Every install reported actors, items, macros, cards and rolltables as failed, even though the map pack had arrived complete. Those five files are empty in every pack, and being empty is exactly what broke them: compressed in transit they announce a size larger than their contents, which the module read as an interrupted download. It then tried to resume a file that was never incomplete. Nothing was ever missing from your world, but the report said otherwise and there was no way to tell a real failure from this one.
- Fixed: Beneos creatures placed on a map used the artwork from the author's own copy instead of the one installed in your world. On a map that placed such a creature the token could show the wrong image or none at all.
- Fixed: Starting a world could leave the what's-new window closed and the update notice with it. Foundry keeps audio locked until you have clicked something, and the window waited for a sound that could never load. It now carries on either way.
- Fixed: A world with no internet connection waited fifteen seconds at start for a sign-in that could not happen, then showed the window as though no account existed. Offline worlds now stay silent.
- Fixed: The close button in the news and sign-in dialogs was a wide empty box with no cross in it.
- Fixed: The new-content rows on the Home tab were not sorted and showed whatever the catalogue happened to list first, which is why SRD entries appeared under "new". They are now ordered by publication date, newest first. A quiet correction to an old creature also no longer marks it as new.

**Improved**
- Improved: The Home tab rows are a release timeline again. They used to list only what you did not own yet, so an account that owns the current release saw a single tile under "new creatures". They now show what Beneos published lately, the same list whether you are signed in or not, with your ownership deciding the badge rather than whether the entry appears at all.
- Improved: The what's-new window reveals your unlocks one after another instead of listing them at once, each with its artwork shown whole and a note as it lands. Map packs get a full-width cover, creatures, items and spells a grid of tiles. A large haul still finishes in about two seconds, and reduced-motion settings show the finished card as before.
- Improved: The gold filter for items runs on a logarithmic track. Most items cost a few thousand gold against a maximum in the hundreds of thousands, so the old linear slider spent almost its whole travel on a handful of expensive pieces.
- Improved: News cards on the Home tab line up. The link and the publication date sit on a fixed footer line, so a row of cards no longer reads as ragged, and the date is shown in your own language.

### 14.4.5 # 2026-08-05

**New**
- New: When you start your world, Beneos tells you what your account has gained since you last looked. Downloads unlocked by your Patreon support and content you bought in the shop are shown as two separate cards, each listing the releases, creatures, items and spells that are new for you, with their release image at full size. Click an entry and you land on it in the Beneos Cloud window, ready to install. The window only appears when there is genuinely something new for your account, it is shown to Game Masters only, and it can be switched off in the module settings. What you confirmed is remembered on your Beneos account rather than in the world, so a purchase is celebrated once instead of again in every world you open.
- New: Remove an installed release from your world again. A trash button sits next to the install button on any release you have installed, and on the individual maps that belong to it. After a confirmation it takes the release's scenes, actors, journals, items and folders back out of the world, removes its tracks from your playlists and frees the disk space its downloads occupied. Maps that another installed release still needs are left alone. Removal always covers a whole release, so the button on an individual map removes that map's release.

**Fixes**
- Fixed: Large downloads failed on slow or unstable connections. Every retry restarted the file from the beginning, six parallel downloads split a thin line into trickles, and a fixed time limit made the biggest files impossible to finish. An interrupted transfer now continues where it stopped, the number of parallel downloads drops to two when the connection cannot carry six, and the time limit scales with the size of the file.
- Fixed: The Beneos Cloud browser could show you as a patron while every release stayed locked with a "Join Patreon" button. It happened when the cloud no longer recognised the sign-in stored in that world, for example after signing in from many different worlds. The module kept the old patron state forever instead of noticing. It now clears the stale sign-in and asks you to sign in again, which restores your access. Being offline never clears anything.
- Fixed: "Only installed" and the other entries of the Show filter had no effect on individual maps. The list kept showing everything while the filter read as active.
- Fixed: A journal could go missing during an install while everything else arrived. One handout page had been saved without a name years ago, and Foundry refuses to create such a page, which cost the whole journal and left the map's note pin pointing at nothing. Pages without a name are now given one during the install, so the journal arrives intact.

**Improved**
- Improved: The install button on a release that is already in your world now reads "Install Again", so it is clear that the release is installed and the button offers a fresh copy rather than a first install.
- Improved: Installing a release no longer sends the module through every scene in your world to check which maps can be switched to a still image. It now checks only the scenes the release just brought in, which removes a burst of pointless requests after every install.

### 14.4.4 # 2026-07-30

**Fixes**
- Fixed: Content you bought in the shop showed up as locked in the Beneos Cloud browser, with a "Join Patreon" button where the Install button belonged. The module decided access from your Patreon membership alone and ignored the answer the server had already given it, so a purchase, an admin gift and loyalty content were all treated as if you owned nothing. Access now follows the server, which knows about every way a release can be unlocked.
- Fixed: The same wrong check also hid individual maps of a release you had paid for.

**New**
- New: Locked map releases now offer a "Buy pack" button next to "Join Patreon". It links straight to that release's shop page and only appears when the release is actually for sale, so it never leads to a dead page. One purchase unlocks the release permanently, with no membership required.

**Removed**
- Removed: The Moulinette installer. Every map in the catalogue installs through the Beneos Cloud pipeline, so the second install button, the marketplace hand-off and the Scene-Packer import path are gone. Existing worlds are untouched: the repair that keeps older Moulinette-installed asset paths working stays in place.

### 14.4.3 # 2026-07-30

**Fixes**
- Fixed: A top-down token whose image was not a `.webp` was treated as a 2.5D token. Mode detection only recognised the exact string `-top.webp`, so a correctly named `-top.png` had its scale stored under `tokenizedScale` and the carefully sized top-down view was silently lost. Variant detection had the same restriction: `-2-top.png` counted as having no variant, so its value overwrote the shared default instead of the variant entry.
- Fixed: The creator mode wrote scale and anchor as a full replacement of the `flags.world.beneos` subtree. It now writes only the `rendering` path, so sibling data such as `tokenKey` or the content signature can no longer be lost by an error in that code.

**Internal**
- The two creator-mode writers were merged into one place, `BeneosUtility.beneosPersistRenderValues`. Both the automatic save and the Beneos Development Tools now go through it, so the variant map, the leading-variant rule and the per-axis anchor handling cannot drift apart again. It also awaits its write and reports back, which the old fire-and-forget version could not.
- New `BeneosUtility.getBeneosRenderOverrides` reads the stored scale and anchor without falling back to the built-in defaults, so a tool can tell "nothing is stored" from "the stored value is 1.1".
- `syncActorPrototypeRenderProfile` takes an option to skip the Beneos-creature check. The default is unchanged.

### 14.4.2 # 2026-07-26

**Fixes**
- Fixed: "Install Missing Pack" on a Point of Interest pin could download the wrong release. Which release you got depended on the order of entries in a catalog file, so releases 5, 8, 15 and 16 reliably installed a Single Map pack instead of the battlemap release of the same number, and roughly a dozen more numbers were one reshuffle away from the same fate.
- Fixed: Releases with a letter suffix (20b, 42b, 42c, 46b, 47b, 53b, 57b, 57c, 70b, 70c, 93b) could not be reached at all. The suffix was dropped, so a pin pointing into "Vallaki Streets" (20b) installed "Coffin Makers Shop" (20).
- Fixed: A pin whose release could not be identified fell through to a name similarity match that could start a multi-gigabyte download of a completely unrelated pack.
- Fixed: Destinations that live in a release whose name does not carry their number now resolve correctly. The Barovia region map is the largest case: over 400 pins across 34 releases pointed at it, and every one of them offered the wrong download.

**New**
- New: Beneos now ships a destination index built from the release packages themselves. A teleporter pin is resolved by the identity of its target journal, not by a number parsed out of a journal name, so the answer no longer depends on naming that was frozen when the pack was built.
- New: The install prompt names the release it is about to download and the destination scene inside it, instead of showing only a release number.
- New: When no release provides a destination, Beneos says so plainly instead of proposing a download. Installing the wrong pack costs you disk space and does not fix the pin, so an honest "unknown" is now preferred over a guess.

**Improved**
- Improved: The index refreshes itself from the Beneos Cloud in the background and falls back to the copy shipped with the module, so resolution keeps working offline.
- Improved: Public API for the Point of Interest Teleporter. `installReleaseByNumber` keeps working unchanged for older versions of that module, and they benefit from the corrected resolution without needing an update.

### 14.4.1 # 2026-07-17

**Fixes**
- Fixed: Installing a map release through the manual ZIP import could silently drop every bundled creature on affected releases, leaving character and NPC pages empty. All bundled actors now import correctly.
- Fixed: On Foundry V14, tokens from an installed map could stay invisible even though their actors were present. Placed tokens now render as expected.
- Fixed: The install report now lists every document that failed to import, instead of showing a clean result while content was quietly missing.
- Improved: The Beneos Tour resolves its assets at their installed location and no longer points at a few dead ambience sounds.
- Improved: Reliability and reporting of the cloud installer and the V13-to-V14 import bridge.

**New**
- New: Update notification. When a newer Beneos Module version is available, a notice on world start shows your installed version, the available version, and a Patchnotes button that opens the in-module change log.

### 14.4.0 # 2026-07-13 | Beneos 4.0

**Battlemaps via Beneos Cloud**
- New: **Battlemap downloads now run through the Beneos Cloud.** Maps are downloaded and installed directly by the module. Moulinette is no longer required and no longer used.
- New: **Creature drawer.** Clicking a release opens a drawer with a large cover and a scene list showing exactly what is included and what is already installed.
- New: **Bundle downloads.** Bundles install all their releases in sequence with one click. Bundle cards show a campaign chip and a green check when everything is installed.
- New: **Pre-install dialog.** Before a download starts you pick the variant (4K or HD) and see the download size.
- New: **Download protection and auto-repair.** Every downloaded file is verified. Faulty or incomplete installations are detected and repaired automatically where possible; otherwise you get a clear failure report.
- New: **Manual ZIP import.** Foundry ZIPs downloaded from the website can be imported into a world directly through the module.
- New: **Free maps.** Free releases can be installed without a Patreon membership.
- New: **Browse before login.** The full map catalog is visible while logged out; downloads stay account-gated.
- Improved: Scene ambience playlists are merged without duplicate tracks when installing multiple releases.

**Creature Drawer**
- New: **Creature Drawer on battlemaps.** Beneos battlemap scenes now carry a drawer with thematically fitting free and Beneos creatures. Drag and drop places them on the map; missing creatures are downloaded and installed automatically.

**Beneos Cloud and Your Library**
- New: **One cloud for both Patreons.** A single Beneos account now covers Beneos Battlemaps, Beneos Creatures Spells and Loot, and shop purchases. The cloud detects your memberships and purchases automatically.
- New: **Your Library online.** Your personal library at beneos-battlemaps.com lists all your downloads in one place (map ZIPs per tier, Foundry packs). Free content can be downloaded online with a free account.
- Improved: **Login flow.** The one-time-code login got a resend button with countdown, email confirmation before account creation and email prefill.

**Documentation**
- New: **In-module documentation.** A built-in wiki window documents every module feature, available in all 13 languages.

**Content**
- Improved: **All maps re-encoded.** Map files load about 30 percent faster, loop better and use fewer system resources.
- Improved: **Ambiences for every map**, including older releases.
- Improved: Thousands of fixes across existing Foundry scenes.
- Improved: Search engine performance for browsing, finding and downloading.

**Also part of Beneos 4.0** (shipped in recent module updates, see entries below): top-down tokens for every creature, the Creature Codex and Combat Autopilot, item Origins with set bonuses and the Item Radar, the loot and shop generators, and the Beneos Tour in 13 languages.

### 14.3.1 # 2026-06-15
- Improved: **Plays nicer with other modules.** Beneos now hooks into Foundry's drag-and-drop through libWrapper, so it no longer clashes with other modules that touch the same drop handling.

### 14.3.0 # 2026-06-13
- New: **Passwordless Beneos Cloud login.** Connect a Foundry world to your Beneos Cloud account with just your email: we send a one-time code, you enter it, done. No password to remember.
- New: **Sign up from inside Foundry.** If you do not have a Beneos account yet, entering the emailed code creates one for you and links it to the Beneos shop, so your library and purchases share one identity.
- New: **Anonymous usage insights (GM-only, opt-out).** With your consent the module sends anonymous, GM-only data (no player data, no names) so Beneos can spot broken content and improve releases. You can turn it off any time in the module settings. We use this anonymous information to proactively identify which releases are causing issues in which environments (self-hosted, hosting services, etc.) so that we can fix them without needing a report.
- Improved: **Older logins keep working.** Existing password logins continue to work, so worlds on previous versions are unaffected.

### 14.2.0 # 2026-05-31
- New: **Creature Codex.** Every Beneos and SRD creature now has its own in-Foundry codex, opened from the Token HUD, the actor-sheet header or in the Beneos Cloud Windows. It gathers the creature's lore, story hooks, foreshadowing clues, read-aloud combat moments and a full tactical guide in one window, so you can run any monster without leaving the table.
- New: **Combat Autopilot.** During combat a single autopilot window follows the turn order and shows the active creature's play for the current round: opening move, primary and bonus actions, movement, positioning, target priority and reactions. Ability chips fire the action or open the item, HP is editable inline, and you can mute the autopilot per creature.
- New: **Stat-block PDFs inside the codex.** Pull a creature's printable PDF straight from the Beneos Cloud with one click and read it in a built-in viewer window, no browser tab and no leaving Foundry.
- New: **Poppable journal art.** The journal illustration in the Creature Codex and Autopilot is clickable: it pops out full-size with a Show-Players button, so you can reveal the art to your table in one click.
- New: **Read-aloud Combat Theater.** Each creature carries cinematic read-aloud text for its first appearance, its signature abilities and its death, with a one-click popup for the death moment. Prompts you have used dim out so you can track what is already narrated.
- New: **Origins, set bonuses and the Forge.** Beneos loot is now organized into Origins with set bonuses (Resonance at two attuned items, Perfect Harmony at three) and item-level Echo effects. The Forge lets you imprint any Origin onto your own or mundane SRD items, so the Origin's name, icon and bonus rules apply to gear you already use.
- New: **Origin Radar.** Push a live Origin "ping" to your players: anyone carrying an attuned item of that Origin feels it on a compass on their character sheet, with detail that sharpens from direction, to rarity, to exact location and name as they attune more matching items.
- New: **Beneos Codex hub.** A new book icon opens the interactive Beneos documentation. Its Item Codex covers the full Origins, Echo, Resonance and Harmony system with an attunement simulator, plus the Forge and the loot and shop generators in one place.
- New: **Item Companion panel.** Open an item that carries Beneos loot data and a companion panel appears beside the sheet showing its Origin, tier and rarity with a flip-card preview, while hiding the duplicated stat lines that used to clutter the description.
- Improved: **Clearer installed Loot and Spell text.** In the Cloud search results, installed loot and spell descriptions now highlight key phrases and render dice notation (such as 2d6 or 1d8) as clean chips, so the rules read at a glance.
- Improved: **Faster settings access.** The Beneos Cloud settings popup keeps only the everyday controls (account, tour) and adds a one-click "Open Foundry module settings" button for everything else, so nothing is duplicated.

### 14.1.2 # 2026-05-23
- Fixed: Installation of the Top-Down tokens should now be available and functional for all creatures. 
- New: All Top-Down creatures now feature individual scaling based on their visual size.
- New: Version 1 of the Beneos FX Suite has been implemented. All Top-Down tokens now include dynamic drop shadows, and additional effects for custom creatures will also be available in the future.
- New: When installing a large number of assets simultaneously, users now receive a notification asking whether they want to directly install the assets into the world or simply make them available offline.
- New: Large bulk downloads can now also be canceled during installation.
- Improved: Complete update of all 2.5D tokens to the new design.
- Improved: Additional safety mechanisms have been implemented to ensure that users always see the assets they actually have access to.
- Improved: Several smaller fixes have also been added for the grid and list views across the different sections.

### 14.1.1 # 2026-05-21
- Fixed: A wrong icon path has been fixed.
- New: Loot and Spells now also display their description texts directly inside the module once installed, allowing you to read assets that already exist in your world directly from the search engine.

### 14.1.0 # 2026-05-11
- New: **Top-Down Token Mode.** All Beneos Creatures and SRD creatures now ship with top-down icons in addition to the established 2.5D portrait tokens. Right-click any creature on the canvas to switch between top-down and 2.5D in place; the Cloud search results expose both styles as variants; the Creatures sidebar has a new Default Style filter so drag-and-drop or one-click installs land in your preferred orientation.
- New: **Loot Generator.** A new action button in the Loot tab opens a generator window where you pick the player level and the loot-quality dial; the module rolls a thematic, level-appropriate selection from all SRD and Beneos items you have access to, shows the probability behind each result, and lets you push the rolled items and the gold roll straight to a player's character sheet.
- New: **Magic Shop Generator.** A second new action in the Loot tab opens a shop generator. Pick a shop archetype - Tavern, Armor, Weaponsmith, Thieves' Guild, Alchemist, and more - and the generator rolls a believable, priced inventory from SRD + Beneos items. Give the shop a name, save it, and it is integrated into your world's Item Browser in its own folder, re-openable any time.
- New: **Asset Repair Tool.** When Foundry can't load a Beneos asset - the typical cause being a Moulinette install that moved files to a folder that doesn't match the references - the module now offers a one-click "Try to repair locally" flow. It scans the world for broken Beneos references, deep-scans your data folder for the files, derives a path mapping per pack, previews the rewrite and applies it on Apply. Reachable from the missing-asset watcher dialog, the post-install dialog, the Foundry module settings menu and the new entry in the Beneos Cloud settings window.
- Improved: **Cloud Settings layout.** The Beneos Cloud settings window now uses the full available width, so longer German, Italian and Portuguese descriptions stay readable on a single line instead of stacking three words wide.
- Improved: **Toolbar toggle stability.** Clicking the Beneos toolbar icon while the Cloud window is already open is now a no-op - no more replaying the splash overlay and start sound on a window that's already on screen. Close the window through the standard window controls.
- Improved: **13-language localization sweep.** A large translation backlog has been cleared - Cloud tabs, Install / Update / New / Installed chips, source filters and Patreon-connection labels were missing in many languages; that's all native now across German, French, Spanish, Italian, Portuguese (Brazil), Portuguese (Portugal), Polish, Czech, Catalan, Japanese, Korean and Traditional Chinese.
- Improved: **Refreshed visuals.** Updated icons across all Loot and Spell entries, plus refreshed creature thumbnails in the search engine.
- Fixed: Installed creatures that had been deleted from the world while still living in the compendium no longer throw an error in the Cloud window.
- Fixed: Various spelling fixes across the module.

*Coming up next: matching 2.5D companion tokens for the new top-down variants are in production and will land in a near-future release - the search engine already shows their slots so the upgrade arrives transparently. Per-creature effect animations (poison auras, lightning, and similar) are also in development and will be added where it fits the creature thematically.*

*Translation polish: if any wording reads awkwardly in your language, ping us on Discord and we'll patch it quickly - we want every language to feel native.*

### 14.0.6 # 2026-05-04
- New: **SRD Spells and Items.** We have integrated all SRD spells and SRD items from the D&D 5.5 version into the Beneos module. This is new.
- New: **New Icons.** All spells and items now have updated icons that better match the overall design and provide clearer, more useful information.
- Improved: **SRD Filter.** Spells and items now also include an SRD and Beneos Original filter, allowing you to switch between them. Beneos Original content is slightly highlighted in the search to distinguish it from generic SRD content.
- Improved: **Performance.** There have also been some performance improvements when displaying large numbers of battlemaps in the search engine.

### 14.0.5 # 2026-05-04
- Fixed: Minor fix for the Beneos Tour (Battlemap Tour)

### 14.0.4 # 2026-05-04
- New: **Beneos Cloud - completely redesigned interface.** A modern browse-and-install window with a fresh look, smoother animations, faster rendering and a cleaner layout designed around how you actually pick assets. Replaces the old Search Engine across Creatures, Maps, Items and Spells.
- New: **Beneos Cloud toolbar button.** The Cloud has a new permanent home in the left scene-controls toolbar, no longer hidden inside the Actor Directory. Open it from anywhere in Foundry - even on a fresh world before you've placed a scene.
- New: **Grid and List view modes.** Toggle between dense list cards or portrait-style grid tiles depending on how you like to browse. Your preference is remembered between sessions.
- New: **Asset detail drawer.** Click any creature, map, item or spell to slide open a side panel with full details - stats, tags, source, lore - without leaving the result list.
- New: **Bulk install actions.** Install all new content, all updates, every asset in your current view, or your entire backlog with a single click. Confirmation dialogs protect you from triggering large downloads by accident.
- New: **Multi-select with Ctrl/Cmd+click.** Pick several assets at once and install or drag them as a batch.
- New: **Smart asset grouping.** Search results are now organized into "New", "Updated" and "All Assets" sections so you immediately see what needs your attention.
- New: **Asset integrity check.** When you open a scene that uses Beneos content, the module verifies all referenced assets are actually on disk. If something's missing, you get one clear dialog with a link to the troubleshooting FAQ - no more silent 404s mid-session.
- Improved: **Search and filtering across the board.** Challenge Rating and Gold Price now use dual-thumb range sliders. Source and Biome filters support multi-select, with separate Biomes for Maps and Creatures (no more cross-contamination). New filter types: Faction, Campaign, Fighting Style, Purpose, Spell Type, Casting Time, Origin and Tier. Filters that don't apply to your current dataset hide themselves automatically.
- Improved: **Account and login.** Clearer error messages for network issues and invalid credentials. Patreon tier is re-checked on every login, so newly unlocked content shows up immediately without a manual reload. Automatic reconnect when you load a world while still signed in.
- Improved: **Performance.** Even searches with thousands of results stay responsive - cards load in as you scroll, thumbnails are fetched on demand, and the Cloud window no longer competes with the Foundry canvas for paint cycles.
- Improved: **Offline mode.** When the Beneos Cloud is unreachable, the search engine falls back to a local cached database. Cards from offline content show a clear cloud-offline indicator and disable installs until you're back online.
- Improved: **Battlemap browsing.** New filters for Brightness and Adventure, plus a Release-focus dropdown to zero in on a single map pack at a time.
- Improved: **Item filters.** Type names are deduplicated ("Light Armor" instead of "Light Armor +1/+2"), and Rarity is sorted in canonical D&D order (Common → Legendary) instead of alphabetically.
- Improved: **Patreon link awareness.** The footer's Patreon link now adapts to your current tab - Creatures/Loot/Spells link to the Beneos Tokens Patreon, Maps links to the Beneos Battle Maps Patreon.
- Improved: **Toast notifications.** Cleaner install confirmations, accurate counts of queued assets, and explicit Moulinette availability warnings.
- Improved: **13-language localization.** Full coverage of every UI string, tour step, notification and Easter-egg quote across English, German, French, Spanish, Italian, Portuguese (Brazil), Portuguese (Portugal), Polish, Czech, Catalan, Japanese, Korean and Traditional Chinese.
- Improved: **Smaller download.** Removed leftover assets from the previous interface to slim down the module package.

### 14.0.3 # 2026-04-28
- New: **Dark Mode support across the entire module.** Beneos creature, spell and loot journals - including all immersive integration boxes, tactical guide cards and DC check panels - now follow your active Foundry color scheme. Light mode keeps the classic beige + Beneos-red look, dark mode switches to a warm dark background with Beneos-gold accents that's easy on the eyes during long sessions.
- New: **Cloud News & Welcome dialogs** are now styled in the same dark-with-gold-glow CI as the rest of the Beneos onboarding, with subtle pulsing border for the latest message. Cloud-side announcements stay readable regardless of your Foundry theme.
- Improved: **Asset installation feedback** is now localized in all 13 languages and tells you exactly what to do next. Bulk installs explicitly point you to the Beneos Compendium where your tokens, spells and loot are ready to drag onto the scene; single Drag & Drop installs get their own concise confirmation.
- Improved: **Patreon tier auto-refresh.** Your tier status is now re-verified automatically every time you log in to the Beneos Cloud - newly unlocked content shows up without manual reload.
- Improved: **Missing-asset helper** now opens our always-current online FAQ in a new browser tab instead of a local troubleshooting journal that may have aged out with older Beneos installs. Moulinette-installed assets are now checked too, so users who installed packs through Moulinette get the same guidance.
- Improved: **Tour audio lifecycle.** Tutorial music no longer "follows" you onto unrelated scenes if you cancel a tour or navigate away - every other scene's own ambience plays cleanly.
- Fixed: Search engine occasionally failed to refresh after rapid filter changes (#331).

### 14.0.2 # 2026-04-22
- Updated: Automatic reference detection for missing assets has been improved and now points to an external URL instead of an internal journal (which, if present, is not updated and therefore offers no added value)

### 14.0.0 # 2026-04-19
- New: Foundry **V14 compatibility** - full module re-integration and migration for Foundry VTT V14. Existing V13 behaviour is preserved via a parallel v13/v14 data path.
- New: **Setup Tour** - interactive first-run tour that guides new users through the Moulinette Cloud login, filtering the Beneos creator and pack, and then automatically downloads + installs the Getting Started pack as a playable scene via ScenePacker.
- New: **Getting Started Tour** - comprehensive in-world demo tour based on a dedicated demo pack that walks players through every Beneos product line: Beneos **Battlemaps**, **Creatures**, **Spells**, and **Loot**, including the token HUD, skin variants, journal integrations, and the Beneos Search engine.
- New: **First-run prompt** - new patrons installing the module for the first time see a styled welcome dialog with an animated preview GIF and a "Don't show again" option, offering a one-click start of the Setup Tour.
- New: **Reference Checker** - users with incomplete or corrupt Beneos downloads now see a guided Beneos-styled notification with step-by-step recovery instructions instead of silent failures.
- New: **13 languages** - full translation of the tour system, prompts, and UI strings: Català, Čeština, Deutsch, English, Español, Français, Italiano, Polski, Português (Brasil), Português (Portugal), 日本語, 한국어, 繁體中文. The "Available in your language" intro step now lists all languages in alphabetical order.
- Updated: **Beneos documentation** Partially rewritten to match the new tour-driven onboarding, the V14 behaviour, and the Reference-Checker recovery flow.
- Updated: **DM-only information hidden from players by default** - all navigation icons, DM teleporters, and DM-facing overlays are now blanket-hidden for logged-in players, so only the GM sees them. Since this behaviour is now built into the Beneos module itself, the **LockView** module is no longer required and has been removed from the dependencies.
- Fixed: Multiple V13→V14 migration issues uncovered during integration (Application v1→v2 patterns, hook signatures, scene/actor data paths, tour DOM lifecycle).
- Fixed: Tour tooltip no longer lingers on screen during the post-install page reload.

### 13.2.10 # 2026-05-05
- Added: Beneos Cloud Message for Beneos Battlemaps Patrons (stating the cloud is only for Beneos Tokens Patrons for now)

### 13.2.9 # 2026-02-04
- Fixed: Loyalty Tokens are not displayed as available for some players
- Fixed: Lore text for items and creatures is now displayed more clearly
- Fixed: e.target?.closest is not a function error
- Fixed: Alternative token skins are now displayed correctly again
- Fixed: Log into Cloud Console randomly disappears
- Fixed: Missing moulinette references to battlemaps have been restored
- Added: Capital letters for map names for better readability
- Added: New spells and items are now always displayed at the top of the search list


### 13.2.8 # 2026-01-09
- Fixed: Uncaught TypeError: e.target?.closest is not a function
- Fixed: Alternative Token Skins are displayed colour-negative
- New: Module Setting - Disable Death Icon at 0 HP
- New: Advanced "Confirm Password" in Cloud Registration Process

### 13.2.7 # 2025-09-24
Changed Dependencies

### 13.2.6 # 2025-09-20
- New: There are new filter options for Beneos tokens. Campaign shows suggestions for campaigns where the creature fits well. Faction shows allies of the creature with synergy effects. Source now allows you to filter by Beneos tokens, SRD tokens, loyalty tokens, and shop content.
- New: We now have a news and welcome window for new users, with links to the setup and our Discord for questions.
- New: All tokens now have a label-formatted tactical guide in which terms and conditions are individually formatted to improve readability and make them even easier to understand.
- New: All assets downloaded from the Beneos module are now world-specific, meaning they must be downloaded individually for each world, but they will no longer be deleted during module updates.
- Updated: The tokens interface has been modified and the filters have been sorted alphabetically.
- Fixed: The Download ALL button on the cloud website has been fixed.
- Fixed: Several typos and rogue spaces. Dieser Text bricht jetzt ganz normal um, wenn du das Journalfenster verkleinerst.


### 13.2.5 # 2025-09-06
 - World compendiums have now been created for each world in which the downloads are stored. This means that the compendium will only be emptied during this last update and will remain untouched in the future, even during updates.
 - Cloud Website now has an "Already downloaded indicator"
 - Not all variants of a token are installed in the actor browser anymore, only the first one (the rest is controlled on the canvas via the variant skin feature).
 - There is now free content for non-Patrons to view a selection of tokens, spells, and items.
 - Fixed: Download ALL via the cloud website now works as expected again.

### 13.2.4 # 2025-09-03
 - Additionnal checks for corrupted data structures in users world preventing loading

### 13.2.3 # 2025-09-02
 - Additionnal checks when dealing with the beneosTokens data structure
 - Remove deprecated settings

### 13.2.2 # 2025-09-02
 - improved encoding to fix login issues with the HTTP protocol

### 13.2.0 # 2025-09-01
Complete rework of the Beneos tokens, spells, and items module infrastructure
- Beneos Battlemaps is not affected (yet)
- Tokens, spells, and items are now installed directly into the Foundry VTT world via the Beneos Cloud
- Manual installation (including compendium rebuild) is no longer necessary or possible
- All content is installed via the Beneos search engine
- There is a new setup video in English, German, and French: https://www.youtube.com/watch?v=6lTrpOILOTo
- The Beneos module must now be linked to a Beneos account (https://beneos.cloud/).

### 13.0.1 # 2025-05-29
 | For FoundryVTT v13+
Update: Dependency Manifest Links
Added: FXMaster as dependency again because it was unexpectedly updated

### 12.1.0 # 2025-01-08
- Fixed some incompatibilities
- Beneos Search Engine has been updated (New images to reflect the new 2.5D tokens)
- Added a new tabletop mode (deactivated at the moment until it's 100% pollished)
- Added the ability to read and work with new beneos tokens, spells and loot
- Added new Icons for the new Beneos Module

### 12.0.6 # 2024-09-02
- Fixed a V12 bug preving button functions on actor context menu

### 12.0.5 # 2024-07-14
- Added compatibility with the Vision5E Module

### 12.0.4 # 2024-06-16
- The module handles the TokenDocument5e#actorData Warning now
- We added a progress bar for the import process to give more feedback
- We added several optimizations for V12
- We drastically optimized the cleaning process for compendiums. The cleaning should now be 60% to 90% faster.

### 12.0.3 # 2024-05-29
- The search engine works properly again

### 12.0.2 # 2024-05-27
- Fixed An JS issue that changed the behaviour of the "this" keyword. This should lead to a more consistent The Forge integration

### 12.0.1 # 2024-05-23
- Added V12 compatibility for the core module (not the dependencies!)
- Added solutions to prevent the "The token key see seems wrong" from appearing this often
- Added compatibility with the Rideable module

### 11.0.11 # 2024-03-06
- The Beneos Module does not affect PF2E Sheets anymore
- We fixed a bug that prevented the journal icon from appearing
- Tokens are rotated towards the direction they are moved again
- We fixed a bug that prevented items from beeing draged and droped into the recent Foundry VTT DnD v3 System
- Search Engine links are now opened in a new browser window

### 11.0.10 # 2024-02-01
- New Feature Static Switcher: Make animated map a static image to safe performance
- New Feature Direct Download: If you find a map in the search engine, you can now download it directly in Moulinette via the download icon without having to search for a long time.
- Map Icons are larger now
- Classes have been fixed in the search engine for spells
- Titles are now cut off if they have too many characters in the search engine

### 11.0.9 # 2023-12-18
- Fixed: You can  drag and drop assets from the search engine after a content scan without F5 again.
- Fixed: Tooltip Descriptions

### 11.0.7 # 2023-12-9
- Fixed: Icon Pathing for Module related icons
- Added: Code Optimization


### 11.0.6 # 2023-12-8

- Added: Abilitiy icons to the module to make it easier for hosting service user and shop customers to install tokens
- Added: The module now checks if the beneos_assets folder is present and correctly named

