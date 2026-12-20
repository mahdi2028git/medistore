package ir.saba.productioncalculator;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;

public final class ReportPdfProvider extends ContentProvider {
    private static final String DIR = "saba-report-shares";
    private static final long KEEP_MILLIS = 24 * 60 * 60 * 1000L;
    private static final String DISPLAY_NAME = "Saba-order-plan.pdf";

    static Uri save(Context context, byte[] pdf) throws IOException {
        File dir = new File(context.getCacheDir(), DIR);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Report folder");
        File[] stale = dir.listFiles();
        if (stale != null) {
            long cutoff = System.currentTimeMillis() - KEEP_MILLIS;
            for (File f : stale) if (f.isFile() && f.lastModified() < cutoff) f.delete();
        }
        File file = File.createTempFile("report-", ".pdf", dir);
        try (FileOutputStream stream = new FileOutputStream(file)) {
            stream.write(pdf);
        } catch (IOException e) {
            file.delete();
            throw e;
        }
        return new Uri.Builder().scheme("content")
                .authority(context.getPackageName() + ".saba-reports")
                .appendPath(file.getName()).build();
    }

    @Override public boolean onCreate() { return true; }

    private File resolve(Uri uri) throws FileNotFoundException {
        Context context = getContext();
        if (context == null || !"content".equals(uri.getScheme())
                || !(context.getPackageName() + ".saba-reports").equals(uri.getAuthority())
                || uri.getPathSegments().size() != 1
                || uri.getEncodedQuery() != null || uri.getEncodedFragment() != null) {
            throw new FileNotFoundException();
        }
        String name = uri.getLastPathSegment();
        if (name == null || !name.matches("report-[0-9]+\\.pdf")) throw new FileNotFoundException();
        File file = new File(new File(context.getCacheDir(), DIR), name);
        if (!file.isFile()) throw new FileNotFoundException();
        return file;
    }

    @Override public String getType(Uri uri) {
        try { resolve(uri); return "application/pdf"; }
        catch (FileNotFoundException e) { return null; }
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(resolve(uri), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Cursor query(Uri uri, String[] projection, String selection,
            String[] selectionArgs, String sortOrder) {
        final File file;
        try { file = resolve(uri); }
        catch (FileNotFoundException e) { return null; }
        String[] columns = projection != null ? projection
                : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(columns, 1);
        Object[] values = new Object[columns.length];
        for (int i = 0; i < columns.length; ++i) {
            if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) values[i] = DISPLAY_NAME;
            else if (OpenableColumns.SIZE.equals(columns[i])) values[i] = file.length();
        }
        cursor.addRow(values);
        return cursor;
    }

    @Override public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException();
    }

    @Override public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException();
    }

    @Override public int delete(Uri uri, String selection, String[] selectionArgs) {
        throw new UnsupportedOperationException();
    }
}
