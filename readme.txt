=== Radio Player Page ===
Contributors: sjimhdez
Tags: radio player, radio station, radio, icecast, shoutcast
Requires at least: 6.6
Tested up to: 7.2
Stable tag: 3.9.0
Requires PHP: 7.4
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Manage your radio stations, radio shows, and weekly schedule.

== Description ==

Radio Player Page manages your radio stations, radio shows, and weekly schedules in WordPress. Your stations play on standalone player pages, and four blocks bring their live streams and schedules to your posts and pages.

Both follow the schedule, so listeners see what's on air and what's up next. The plugin plays the Icecast, Shoutcast, HLS, or DASH stream you already have.

= Radio stations and radio shows =

* **Several stations** – Add as many stations as you need. Each one has its own streaming URL, player page, look, and Weekly Schedule.
* **Radio shows** – Create each radio show once, with its image and descriptions, and use it in any of your stations' schedules.
* **Weekly Schedule** – Place your radio shows in time slots, day by day. A time slot can run past midnight, and the plugin doesn't let time slots overlap.
* **Reruns** – Mark a time slot as a rerun, and listeners see it marked as a rerun on the player page and in the blocks.
* **Test Stream** – Not sure which URL to use? Click **Test Stream** on the station edit screen. It finds the stream behind a playlist or a server page and tells you how to fix common problems.

= Blocks =

* **RPP: Radio Player** – Play a station's live stream anywhere in your content, with its image, its name, and the radio show on air. It plays without the visualizer or the Welcome Audio, reconnects on its own, and only one plays at a time. An optional link opens the player page.
* **On air and schedule** – Three more blocks show a station's radio show on air and what's up next, its weekly schedule, and its list of radio shows.
* **Your theme's colors** – The blocks use your theme's background and text colors. To change them, or the color of the On Air label, use the **Color** panel of each block.

= Player page =

* **Outside your theme** – Each station plays on a clean page at its own URL. Your theme's styles and the scripts and styles other plugins add to your pages don't load there.
* **Stream formats** – Icecast, Shoutcast, MP3, OGG, HLS (`.m3u8`), and DASH (`.mpd`), detected from the streaming URL.
* **Back to live** – Pressing Play after a pause returns to the live broadcast. If the stream drops, the player reconnects on its own and shows an error only if it can't.
* **What's on air** – The page shows the radio show on air and announces the next one when it starts within 10 minutes. Listeners can also open the Weekly Schedule and Radio Shows dialogs.
* **Station Time** – When listeners are in another time zone, they see the station's time and the difference.
* **Your branding** – Choose a logo, a background image, one of eight color schemes, and one of five visualizers. You can also hide the station name or add a link to your website.
* **Welcome Audio** – Optionally, an MP3 such as a station ID or a greeting plays before the live stream the first time a listener presses Play on the page. It can't be paused or skipped.
* **Search and sharing** – Each page has Open Graph and schema.org metadata, with an optional custom title and description.
* **Visualizers** – Oscilloscope, Bars Spectrum, Amplitude Waterfall, Amplitude Bars, and Spectral Particles react to the audio in real time when the streaming server allows cross-origin access (CORS), except in Safari and on iPhone and iPad.
* **Current song** – Turn it on to show the song your streaming server reports, below the station name.
* **Sleep timer** – Listeners can stop playback after 30 minutes, 1 hour, or 2 hours.

= Player page and blocks =

* **Lock screen and media controls** – The station name and logo show on the lock screen, and headphones and media keys can play and pause.
* **Accessible and translated** – Keyboard and screen reader support, in your site's language. The player page includes translations for 12 languages.
* **No tracking** – Nothing tracks listeners or loads from third-party services. Listeners only connect to your website and to your streaming server.

== Installation ==

1. Install and activate the plugin.
2. Go to **RPP → Radio Stations**, add a station, and enter its name as the title. Then fill in:
   * **Streaming URL**: the address of your stream, starting with `http://` or `https://`. Click **Test Stream** to check it.
   * **Player Page**: a published WordPress page.
   * Optionally, **Color Scheme**, **Visualizer**, **Logo Image**, **Background Image**, **Welcome Audio**, and the **Player Display** options.
3. Publish the station and open its player page.
4. To show what's on air, add your radio shows in **RPP → Radio Shows**, then build the station's Weekly Schedule on its edit screen.
5. Optionally, add an RPP block to any post or page and choose the **Radio station** it shows.

**Notes**

* Deactivating the plugin keeps all your data.
* Uninstalling the plugin deletes all stations, radio shows, schedules, and settings, including those in the trash.

== Frequently Asked Questions ==

= Which WordPress page can I use as the player page? =

Any published page without a password, except your site's posts page. Choose it in **Player Page** on the station edit screen. The plugin shows the player at that page's URL instead of your theme, and its own content isn't shown, so an empty one works best. Each page can belong to only one station.

= Which streaming URL do I use? =

The address of the audio stream itself, not your station's website. It's usually the "Listen" link of your streaming server or control panel:

* Icecast: a mount point, for example `https://example.com:8000/live`.
* Shoutcast: version 1 servers need `/;` after the port. Version 2 servers use `/stream` or `/;`.
* AzuraCast, Centova Cast, and other control panels: the station's stream or listen URL.

If you only have a playlist (`.pls` or `.m3u`) or the address of the server's status page, paste it and click **Test Stream**. The plugin finds the stream and offers it with **Use This URL**.

= What does Test Stream connect to? =

Nothing, until you click **Test Stream**. Then:

1. Your WordPress server requests the URL you entered. Only if needed, it also requests the Icecast `status-json.xsl` on the same server and the `https://` version of an `http://` URL. Each request follows up to three redirects and sends your site's address as its origin.
2. If needed, your browser loads the stream without playing it, with a second try without cross-origin access if the first one fails. For HLS and DASH, it loads the stream's manifest instead.

= Why doesn't my stream play, or why don't I see the visualizer? =

The usual causes are cross-origin access (CORS) and `http://` streams:

* MP3 and OGG streams play without CORS, but show a static animation instead of the visualizer.
* HLS and DASH streams from another domain need CORS on the streaming server to play at all, except native HLS on iPhone and iPad.
* An `http://` stream is blocked on an `https://` site. The station edit screen warns you, and **Test Stream** tells you what to fix.

Safari, any browser on iPhone or iPad, and the "reduce motion" setting always show the static animation instead of the visualizer.

= Why doesn't the current song show? =

Select **Show current song** on the station edit screen; it's off by default. The song only shows while the live stream plays (not the Welcome Audio) and the page is visible. Then each listener's browser on the player page asks your streaming server for it:

* MP3 and OGG streams: the Icecast `status-json.xsl` every 20 seconds or, if that fails, the song information inside the stream every 30 seconds. Some servers count each of these lookups as one more listener.
* HLS streams: the stream's ID3 tags, with no extra requests.
* DASH streams: the song isn't shown.

These requests only go to the stream's own server, and never to an `http://` server from an `https://` site. The server must report the song and allow cross-origin access (CORS), which some hosting providers and Shoutcast servers don't.

= Which time zone does the schedule use? =

Your site's time zone, set in **Settings → General**, for all your stations. Choose a city there rather than a UTC offset, so the schedule follows daylight saving time. Listeners in another time zone also see the station's time in the player.

= Where can I get support or report issues? =

In the [support forum](https://wordpress.org/support/plugin/radio-player-page/), for questions, feature requests, and bug reports.

= Where can I view the full source code? =

On [GitHub](https://github.com/sjimhdez/radio-player-page), including the player, the blocks, and their build tools.

== Screenshots ==

1. Oscilloscope visualizer in the blue color scheme.
2. RPP: Radio Player block in the block editor, with the Vertical style.
3. The same block with the Horizontal style and its own accent and background colors.
4. RPP: Weekly Schedule block in the block editor, with what's on air marked.
5. RPP: Radio Shows List block with images, descriptions, and broadcast times.
6. Bars Spectrum visualizer and Station Time in the yellow color scheme.
7. Amplitude Waterfall visualizer with the sleep timer counting down, in the green color scheme.
8. Amplitude Bars visualizer in the red color scheme.
9. The current song, with the station name hidden, in black and white.
10. Weekly Schedule dialog in the pink color scheme.
11. Radio Shows dialog in the orange color scheme.
12. Static animation instead of the visualizer, in Safari on iPhone.
13. Station name, logo, and play and pause controls on the iPhone lock screen.
14. Radio Station edit screen: Streaming URL with Test Stream, Player Page, branding, and Player Display.
15. Weekly Schedule on the Radio Station edit screen, with time slots and reruns.
16. Radio Show edit screen with its descriptions and the Radio Show Image.

== Changelog ==

= 3.9.0 =
* Changed the design of the four blocks, also where you already use them. They now use your theme's background and text colors. For a dark player, choose both a background and a text color in the **Color** panel of the block. If you chose only one of them before, choose the other too. The RPP: On Air block is now at most 320px wide; for the full width, choose its **Horizontal** style.
* Added a color for the On Air label in the **Color** panel of each block. The editor warns you when the label is hard to read. Without a color, or with a palette color that isn't a hex code, the label stays red.
* Changed the play button icon of the player block to black or white, to match the accent color. On a light theme, the white, yellow, green, and orange accents are hard to see, and the editor warns you.
* Added the **Show player page link** setting to the player block, to hide the link icon.
* Changed the Welcome Audio preview on the station edit screen to the WordPress audio player.
* Added the **RPP → What’s New** screen, with the news of this version and the previous one. Its text shows in English until it's translated.
* Added support for WordPress 7.2.
* Changed some margins of the blocks other than the player block to beat the Twenty Twenty theme. A theme now needs a selector with an ID to change them. On classic themes, a theme rule for `.has-background` can change the padding of a player block with a background.

== Upgrade Notice ==

= 3.9.0 =
The blocks now use your theme's colors, also where you already use them. For a dark look, choose a background and a text color in the Color panel. Adds an On Air label color and the What’s New screen.
