/**
 * Program and Station CPT admin: logo/image selector and station welcome-audio
 * selector (wp.media). Uses .radplapag-program-logo-wrapper so one or multiple
 * image blocks (e.g. station logo + background) work, and .radplapag-station-audio-wrapper
 * for the station's welcome audio (mp3) field, previewed with core MediaElement
 * (ADR 0100).
 * Loaded on radplapag_program and radplapag_station edit screens.
 */
( function () {
	if (
		typeof window.jQuery === 'undefined' ||
		typeof wp === 'undefined' ||
		! wp.media
	) {
		return;
	}
	window.jQuery( function ( $ ) {
		let frame;
		let currentWrapper;
		$( 'body' ).on(
			'click',
			'.radplapag-program-logo-select',
			function ( e ) {
				e.preventDefault();
				currentWrapper = $( e.target ).closest(
					'.radplapag-program-logo-wrapper'
				);
				if ( ! currentWrapper.length ) {
					return;
				}
				if ( frame ) {
					frame.open();
					return;
				}
				frame = wp.media( {
					library: { type: 'image' },
					multiple: false,
				} );
				frame.on( 'close', restoreAudioPreviews );
				frame.on( 'select', function () {
					if ( ! currentWrapper || ! currentWrapper.length ) {
						return;
					}
					const att = frame
						.state()
						.get( 'selection' )
						.first()
						.toJSON();
					const url =
						att.sizes && att.sizes.medium && att.sizes.medium.url
							? att.sizes.medium.url
							: att.url;
					currentWrapper
						.find( '.radplapag-program-logo-id' )
						.val( att.id );
					const img = document.createElement( 'img' );
					img.setAttribute( 'src', url );
					img.setAttribute( 'alt', '' );
					currentWrapper
						.find( '.radplapag-program-logo-preview' )
						.empty()
						.append( img );
					currentWrapper
						.find( '.radplapag-program-logo-remove' )
						.show();
				} );
				frame.open();
			}
		);
		$( 'body' ).on(
			'click',
			'.radplapag-program-logo-remove',
			function ( e ) {
				e.preventDefault();
				const wrapper = $( e.target ).closest(
					'.radplapag-program-logo-wrapper'
				);
				if ( ! wrapper.length ) {
					return;
				}
				wrapper.find( '.radplapag-program-logo-id' ).val( '' );
				wrapper.find( '.radplapag-program-logo-preview' ).empty();
				wrapper.find( '.radplapag-program-logo-remove' ).hide();
			}
		);

		/**
		 * Removes the welcome audio player of a preview: pauses it and lets core
		 * MediaElement tear it down, so nothing is left in `window.mejs.players`
		 * (ADR 0100).
		 *
		 * @param {Element} preview `.radplapag-station-audio-preview`.
		 */
		function removeAudioPreview( preview ) {
			const players =
				window.mejs && window.mejs.players ? window.mejs.players : {};
			Object.keys( players ).forEach( function ( id ) {
				const player = players[ id ];
				if ( ! player || ! preview.contains( player.node ) ) {
					return;
				}
				player.pause();
				if ( wp.media.mixin && wp.media.mixin.removePlayer ) {
					wp.media.mixin.removePlayer( player );
				}
			} );
			$( preview )
				.find( 'audio' )
				.each( function () {
					this.pause();
				} );
			$( preview ).empty();
		}

		/**
		 * Shows a welcome audio in a preview: the audio element that core
		 * MediaElement turns into its player, or the native one without it
		 * (ADR 0100).
		 *
		 * @param {Element} preview `.radplapag-station-audio-preview`.
		 * @param {string}  url     Audio URL.
		 */
		function renderAudioPreview( preview, url ) {
			removeAudioPreview( preview );
			preview.setAttribute( 'data-audio-url', url );
			const audio = document.createElement( 'audio' );
			audio.setAttribute( 'class', 'wp-audio-shortcode' );
			audio.setAttribute( 'controls', '' );
			audio.setAttribute( 'preload', 'metadata' );
			audio.setAttribute( 'src', url );
			audio.setAttribute( 'style', 'width: 100%;' );
			preview.append( audio );
			if ( wp.mediaelement && wp.mediaelement.initialize ) {
				wp.mediaelement.initialize();
			}
		}

		/**
		 * Repaints the welcome audio players that the media library destroyed:
		 * its attachment details call `wp.media.mixin.removeAllPlayers()` on any
		 * click, also in the image frame (ADR 0100).
		 */
		function restoreAudioPreviews() {
			$( '.radplapag-station-audio-preview[data-audio-url]' ).each(
				function () {
					if ( ! $( this ).find( 'audio' ).length ) {
						renderAudioPreview(
							this,
							this.getAttribute( 'data-audio-url' )
						);
					}
				}
			);
		}

		let audioFrame;
		let currentAudioWrapper;
		$( 'body' ).on(
			'click',
			'.radplapag-station-audio-select',
			function ( e ) {
				e.preventDefault();
				currentAudioWrapper = $( e.target ).closest(
					'.radplapag-station-audio-wrapper'
				);
				if ( ! currentAudioWrapper.length ) {
					return;
				}
				if ( audioFrame ) {
					audioFrame.open();
					return;
				}
				audioFrame = wp.media( {
					library: { type: 'audio/mpeg' },
					multiple: false,
				} );
				audioFrame.on( 'close', restoreAudioPreviews );
				audioFrame.on( 'select', function () {
					if (
						! currentAudioWrapper ||
						! currentAudioWrapper.length
					) {
						return;
					}
					const att = audioFrame
						.state()
						.get( 'selection' )
						.first()
						.toJSON();
					currentAudioWrapper
						.find( '.radplapag-station-audio-id' )
						.val( att.id );
					currentAudioWrapper
						.find( '.radplapag-station-audio-preview' )
						.each( function () {
							renderAudioPreview( this, att.url );
						} );
					currentAudioWrapper
						.find( '.radplapag-station-audio-remove' )
						.show();
				} );
				audioFrame.open();
			}
		);
		$( 'body' ).on(
			'click',
			'.radplapag-station-audio-remove',
			function ( e ) {
				e.preventDefault();
				const wrapper = $( e.target ).closest(
					'.radplapag-station-audio-wrapper'
				);
				if ( ! wrapper.length ) {
					return;
				}
				wrapper.find( '.radplapag-station-audio-id' ).val( '' );
				wrapper
					.find( '.radplapag-station-audio-preview' )
					.each( function () {
						removeAudioPreview( this );
					} )
					.removeAttr( 'data-audio-url' );
				wrapper.find( '.radplapag-station-audio-remove' ).hide();
			}
		);
	} );
} )();
