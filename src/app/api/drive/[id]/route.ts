import * as google from '@googleapis/drive';
import { getToken } from 'next-auth/jwt';
import { refreshAccessToken } from '../../auth/refreshToken';
import { DRIVE_MODIFIED_TIME_HEADER } from '../mimeTypes';

async function tokenDecode(
  req,
): Promise<{ accessToken: string; accessTokenExpires: number; refreshToken: string | undefined } | undefined> {
  try {
    const token = (await getToken({ req, secret: process.env.NEXTAUTH_SECRET })) as {
      accessToken: string;
      accessTokenExpires: number;
      refreshToken: string | undefined;
    };
    if (token && token.accessToken && token.accessTokenExpires > Date.now()) {
      console.log('Token is valid', token.accessToken);
      return {
        accessToken: token.accessToken,
        accessTokenExpires: token.accessTokenExpires,
        refreshToken: token.refreshToken,
      };
    } else {
      console.log('Token is invalid or expired, needs refresh.');
      return refreshAccessToken(token);
    }
  } catch (error) {
    console.error('Error decoding token:', error);
    return undefined;
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;

  let tokenDetails = await tokenDecode(request);
  if (!tokenDetails) {
    // Handle the case where the token is invalid or expired and couldn't be refreshed
    return new Response(JSON.stringify({ error: 'Authentication required' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const clientId = process.env.NEXTAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_SECRET;

  const auth = new google.auth.OAuth2({
    clientId,
    clientSecret,
  });
  auth.setCredentials({ access_token: tokenDetails.accessToken });

  const drive = google.drive({
    version: 'v3',
    auth: auth,
  });

  try {
    // `?fields=modifiedTime` asks for the file's `modifiedTime` only (#2255): the deck builder
    // checks it before it writes a save made offline, and does not write over a changed file.
    if (new URL(request.url).searchParams.get('fields') === 'modifiedTime') {
      const metadata = await drive.files.get({ fileId: id, fields: 'modifiedTime' });
      return new Response(JSON.stringify({ modifiedTime: metadata.data.modifiedTime }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // The content, with the file's `modifiedTime` in a header, which the deck builder keeps with
    // the loaded deck (#2255). A failed metadata read leaves the header out.
    const [fetchedFile, metadata] = await Promise.all([
      drive.files.get({ fileId: id, alt: 'media' }),
      drive.files.get({ fileId: id, fields: 'modifiedTime' }).catch(() => null),
    ]);
    console.log('fetchedFile.data', fetchedFile.data);

    const modifiedTime = metadata?.data?.modifiedTime;
    return new Response(JSON.stringify(fetchedFile.data), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...(modifiedTime ? { [DRIVE_MODIFIED_TIME_HEADER]: modifiedTime } : {}),
      },
    });
  } catch (error: any) {
    console.error('Google API returned an error:', error);
    if (error?.response?.status === 403 || error?.code === 403) {
      return new Response(JSON.stringify({ error: 'drive_scope_missing' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: 'Google API error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  console.log('file id to delete', id);
  console.log('parms', params);

  let tokenDetails = await tokenDecode(request);
  if (!tokenDetails) {
    // Handle the case where the token is invalid or expired and couldn't be refreshed
    return new Response(JSON.stringify({ error: 'Authentication required' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const clientId = process.env.NEXTAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_SECRET;

  const auth = new google.auth.OAuth2({
    clientId,
    clientSecret,
  });
  auth.setCredentials({ access_token: tokenDetails.accessToken });

  const drive = google.drive({
    version: 'v3',
    auth: auth,
  });

  try {
    const response = await drive.files.delete({
      fileId: id,
    });
    console.log('response.data', response.data);

    return new Response(JSON.stringify(response.data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error: any) {
    console.error('Google API returned an error:', error);
    if (error?.response?.status === 403 || error?.code === 403) {
      return new Response(JSON.stringify({ error: 'drive_scope_missing' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: 'Google API error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;

  let tokenDetails = await tokenDecode(request);
  if (!tokenDetails) {
    // Handle the case where the token is invalid or expired and couldn't be refreshed
    return new Response(JSON.stringify({ error: 'Authentication required' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const clientId = process.env.NEXTAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_SECRET;

  const auth = new google.auth.OAuth2({
    clientId,
    clientSecret,
  });
  auth.setCredentials({ access_token: tokenDetails.accessToken });

  const drive = google.drive({
    version: 'v3',
    auth: auth,
  });

  const { content, fileName, targetParentId, currentParentId } = await request.json();

  // A move request (dragging a deck into/out of a folder) is independent of rename/content
  // updates — it never touches name/media, and a rename/content PUT never touches parents.
  // Drive v3 requires addParents/removeParents to change a file's parent; a plain
  // requestBody.parents overwrite is not supported.
  const isMoveRequest = targetParentId !== undefined && currentParentId !== undefined;

  try {
    const response = isMoveRequest
      ? await drive.files.update({
          fileId: id,
          addParents: targetParentId,
          removeParents: currentParentId,
          fields: 'id, parents',
        })
      : await drive.files.update({
          fileId: id,
          // `modifiedTime` too, so the deck builder knows the version it wrote (#2255).
          fields: 'id, name, mimeType, modifiedTime',
          requestBody: fileName ? { name: fileName } : undefined,
          // Renaming a file (e.g. a saved Report) doesn't need to touch its content — only
          // include media when content is actually being written, so a rename-only PUT
          // doesn't overwrite the file's body.
          ...(content !== undefined ? { media: { mimeType: 'application/json', body: JSON.stringify(content) } } : {}),
        });
    console.log('response.data', response.data);

    return new Response(JSON.stringify(response.data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error: any) {
    console.error('Google API returned an error:', error);
    if (error?.response?.status === 403 || error?.code === 403) {
      return new Response(JSON.stringify({ error: 'drive_scope_missing' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ error: 'Google API error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
