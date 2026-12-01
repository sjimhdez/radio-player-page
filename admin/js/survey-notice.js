/**
 * Dismissal of the new year survey notice (ADR 0080).
 *
 * The X that core adds to the .is-dismissible notice hides it; this script also
 * tells the server, so the notice does not come back for the current user. Only
 * the X dismisses it: the survey link does not. The request is fire and forget:
 * if it fails, the notice shows again on the next load.
 */
( function () {
	document.addEventListener( 'click', function ( event ) {
		const dismiss =
			event.target instanceof window.Element &&
			event.target.closest( '.radplapag-survey-notice .notice-dismiss' );
		if ( ! dismiss ) {
			return;
		}
		const notice = dismiss.closest( '.radplapag-survey-notice' );

		window
			.fetch( window.ajaxurl, {
				method: 'POST',
				credentials: 'same-origin',
				body: new URLSearchParams( {
					action: 'radplapag_dismiss_survey',
					_ajax_nonce: notice.getAttribute( 'data-nonce' ) || '',
				} ),
			} )
			.catch( function () {} );
	} );
} )();
