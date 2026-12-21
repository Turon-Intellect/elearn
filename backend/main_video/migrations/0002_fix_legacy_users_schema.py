from django.db import migrations


def forward_fix_legacy_users_schema(apps, schema_editor):
    connection = schema_editor.connection
    users_table = "main_video_users"
    groups_table = "main_video_group"

    with connection.cursor() as cursor:
        existing_tables = set(connection.introspection.table_names(cursor))
        if users_table not in existing_tables:
            return

        columns = {
            col.name for col in connection.introspection.get_table_description(cursor, users_table)
        }

        # Old DBs had a text column named "group" instead of FK column "group_id".
        if "group_id" not in columns and "group" in columns:
            cursor.execute('ALTER TABLE "main_video_users" ADD COLUMN "group_id" integer NULL')

            if groups_table in existing_tables:
                cursor.execute(
                    """
                    INSERT INTO "main_video_group" ("name")
                    SELECT DISTINCT TRIM("group")
                    FROM "main_video_users"
                    WHERE "group" IS NOT NULL
                      AND TRIM("group") <> ''
                      AND TRIM("group") NOT IN (SELECT "name" FROM "main_video_group")
                    """
                )
                cursor.execute(
                    """
                    UPDATE "main_video_users"
                    SET "group_id" = (
                        SELECT g."id"
                        FROM "main_video_group" g
                        WHERE g."name" = TRIM("main_video_users"."group")
                        LIMIT 1
                    )
                    WHERE "group" IS NOT NULL
                      AND TRIM("group") <> ''
                    """
                )

            cursor.execute(
                'CREATE INDEX IF NOT EXISTS "main_video_users_group_id_idx" ON "main_video_users" ("group_id")'
            )

        # Old DBs had "imgage" typo. Keep values by copying into the current "image" column.
        if "image" not in columns and "imgage" in columns:
            cursor.execute('ALTER TABLE "main_video_users" ADD COLUMN "image" varchar(500) NULL')
            cursor.execute(
                """
                UPDATE "main_video_users"
                SET "image" = "imgage"
                WHERE "imgage" IS NOT NULL
                  AND TRIM("imgage") <> ''
                """
            )

        # Keep auth-safe values for fields that are non-null in the current model.
        if "first_name" in columns:
            cursor.execute('UPDATE "main_video_users" SET "first_name" = \'\' WHERE "first_name" IS NULL')
        if "last_name" in columns:
            cursor.execute('UPDATE "main_video_users" SET "last_name" = \'\' WHERE "last_name" IS NULL')


class Migration(migrations.Migration):
    dependencies = [
        ("main_video", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(forward_fix_legacy_users_schema, migrations.RunPython.noop),
    ]
