=== Radio Player Page ===
Contributors: sjimhdez
Tags: radio player, radio station, radio, icecast, shoutcast
Requires at least: 6.6
Tested up to: 7.2
Stable tag: 3.10.0
Requires PHP: 7.4
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Manage your radio stations, radio shows, and weekly schedule.

== Description ==

Radio Player Page manages your radio stations, radio shows, and weekly schedules in WordPress. Four blocks bring your stations' live streams and schedules to your posts and pages, and each station also plays on its own player page.

The plugin plays the Icecast, Shoutcast, HLS, or DASH stream you already have, and reconnects on its own if the stream drops.

= Radio stations and radio shows =

* **Several stations** – Add as many stations as you need. Each one has its own streaming URL, look, and Weekly Schedule.
* **Radio shows** – Create each radio show once, with its image and descriptions, and use it in any of your stations' schedules.
* **Weekly Schedule** – Place your radio shows in time slots, day by day. A time slot can run past midnight, and the plugin doesn't let time slots overlap.
* **Reruns** – Mark a time slot as a rerun, and listeners see it marked as a rerun on the player page and in the blocks.
* **Test Stream** – Not sure which URL to use? Click **Test Stream** on the station edit screen. It finds the stream behind a playlist or a server page and tells you how to fix common problems.

= Blocks =

* **RPP: Radio Player** – Plays a station's live stream anywhere in your content, with its image, its name, and what's on air. Only one plays at a time. An optional link opens the player page. Choose the Vertical or Horizontal style.
* **RPP: On Air** – Shows the radio show on air, with its image and time slot, and the next one when it starts within 10 minutes. It shows nothing when nothing is on air. Choose the Vertical or Horizontal style, and hide the image if you like.
* **RPP: Weekly Schedule** – Shows the time slots of each day, starting with today or with Monday, and marks what's on air. Choose whether to show the descriptions.
* **RPP: Radio Shows List** – Lists the radio shows in the schedule, with their images, descriptions, and broadcast times, and marks the one on air. You can hide the image, the descriptions, or the broadcast times.
* **Your theme's look** – The blocks use your theme's fonts and its background and text colors, so they fit your website. In each block's settings, you can change the font size, the line height, the margin, and the padding. In the **Color** panel, you can change the background, text, and On Air label colors, and the **Accent** of RPP: Radio Player.

= Player page =

* **Outside your theme** – Each station plays on a clean page at its own URL. Your theme's styles and the scripts and styles other plugins add to your pages don't load there.
* **What's on air** – The page shows the radio show on air and announces the next one when it starts within 10 minutes. Listeners can also open the Weekly Schedule and Radio Shows dialogs.
* **Station Time** – When listeners are in another time zone, they see the station's time and the difference.
* **Your branding** – Choose a logo, a background image, one of eight color schemes, one of five visualizers, and one of three static animations in one of eight colors. You can also hide the station name or add a link to your website.
* **Welcome Audio** – Optionally, an MP3 such as a station ID or a greeting plays before the live stream the first time a listener presses Play on the page. It can't be paused or skipped.
* **Search and sharing** – Each page has Open Graph and schema.org metadata, with an optional custom title and description.
* **Visualizers** – Oscilloscope, Bars Spectrum, Amplitude Waterfall, Amplitude Bars, and Spectral Particles react to the audio in real time when the streaming server allows cross-origin access (CORS), except in Safari and on iPhone and iPad.
* **Current song** – Turn it on to show the song your streaming server reports, below the station name.
* **Sleep timer** – Listeners can stop playback after 30 minutes, 1 hour, or 2 hours.

= Blocks and player page =

* **Stream formats** – Icecast, Shoutcast, MP3, OGG, HLS (`.m3u8`), and DASH (`.mpd`), detected from the streaming URL.
* **Back to live** – Pressing Play after a pause returns to the live broadcast. If the stream drops, the player reconnects on its own and shows an error only if it can't.
* **Lock screen and media controls** – The station name and logo show on the lock screen, and headphones and media keys can play and pause.
* **Accessible and translated** – Keyboard and screen reader support, in your site's language. The player page includes translations for 12 languages.
* **No tracking** – Nothing tracks listeners or loads from third-party services. Listeners only connect to your website and to your streaming server.

== Installation ==

1. Install and activate the plugin.
2. Go to **RPP → Radio Stations**, add a station, and enter its name as the title. Then fill in:
   * **Streaming URL**: the address of your stream, starting with `http://` or `https://`. Click **Test Stream** to check it.
   * **Player Page**: a published WordPress page. You need it for the blocks too.
   * Optionally, **Color Scheme**, **Visualizer**, **Static Animation**, **Static Animation Color**, **Logo Image**, **Background Image**, **Welcome Audio**, and the **Player Display** options.
3. Publish the station and open its player page.
4. To show what's on air, add your radio shows in **RPP → Radio Shows**, then build the station's Weekly Schedule on its edit screen.
5. Add an RPP block to any post or page and choose the **Radio station** it shows.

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

1. RPP: Radio Player block in the block editor, with the Horizontal style and its own accent and background colors.
2. RPP: Radio Player block on the website.
3. The same block with the Vertical style and its own colors, in the block editor of a dark theme.
4. RPP: Radio Player block on the website.
5. RPP: Weekly Schedule block in the block editor.
6. RPP: Weekly Schedule block on the website.
7. RPP: Radio Shows List block in the block editor.
8. RPP: Radio Shows List block on the website.
9. Player page with the Oscilloscope visualizer, in the blue color scheme.
10. Bars Spectrum visualizer and Station Time in the yellow color scheme.
11. Amplitude Waterfall visualizer with the sleep timer counting down, in the green color scheme.
12. Amplitude Bars visualizer in the red color scheme.
13. The current song, with the station name hidden, in black and white.
14. Weekly Schedule dialog in the pink color scheme.
15. Radio Shows dialog in the orange color scheme.
16. Player page in Safari on iPhone, with a static animation instead of the visualizer.
17. Station name, logo, and play and pause controls on the iPhone lock screen.
18. Radio Station edit screen: Streaming URL with Test Stream, Player Page, branding, and Player Display.
19. Weekly Schedule on the Radio Station edit screen, with time slots and reruns.
20. Radio Show edit screen with its descriptions and the Radio Show Image.

== Changelog ==

= 3.10.0 =
* Added the **Static Animation** setting to the station edit screen: Dots, Sweep, or Scanner. Listeners see it when the player page has no visualizer, such as on iPhone and iPad.
* Added the **Static Animation Color** setting, with eight colors. The default red is now slightly brighter on every site.
* Fixed the colors of the blocks: a palette color that isn't a hex code, such as a color with transparency, now applies. Before, the block kept its default color.
* Changed the **RPP → What’s New** screen. It now shows what is coming and a note from the author, and the **Plugins** screen links to it. Its new text shows in English until it's translated.

== Upgrade Notice ==

= 3.10.0 =
Choose the static animation of the player page and its color; the default red is now slightly brighter. Blocks now apply any palette color, also colors with transparency. What’s New shows what is coming.
