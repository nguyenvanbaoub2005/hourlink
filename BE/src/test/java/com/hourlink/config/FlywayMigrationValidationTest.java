package com.hourlink.config;

import jakarta.persistence.Entity;
import jakarta.persistence.JoinTable;
import jakarta.persistence.Table;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.core.type.filter.AnnotationTypeFilter;

import java.lang.reflect.Field;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FlywayMigrationValidationTest {

    private static final Pattern VERSIONED_FILE_PATTERN = Pattern.compile("^V(\\d+)__[a-z0-9_]+\\.sql$");
    private static final Pattern CREATE_TABLE_PATTERN = Pattern.compile(
            "CREATE\\s+TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?`?([a-zA-Z0-9_]+)`?",
            Pattern.CASE_INSENSITIVE
    );

    @Test
    void flywayCoreAndMysqlSupport_areAvailableOnClasspath() throws ClassNotFoundException {
        assertNotNull(Class.forName("org.flywaydb.core.Flyway"));
        assertNotNull(Class.forName("org.flywaydb.database.mysql.MySQLDatabaseType"));
    }

    @Test
    void migrationFiles_followNamingConventionAndSequentialVersions() throws Exception {
        Resource[] resources = loadMigrations();
        assertTrue(resources.length >= 2, "Cần tối thiểu 2 migration (V1 baseline và V2 indexes)");

        Set<Integer> versions = new TreeSet<>();
        for (Resource resource : resources) {
            String filename = resource.getFilename();
            assertNotNull(filename, "Tên tệp migration không được null");

            Matcher matcher = VERSIONED_FILE_PATTERN.matcher(filename);
            assertTrue(matcher.matches(), "Tên tệp không đúng chuẩn Flyway V<n>__<mo_ta>.sql: " + filename);

            int version = Integer.parseInt(matcher.group(1));
            assertTrue(versions.add(version), "Trùng phiên bản Flyway: " + version);

            byte[] bytes = resource.getContentAsByteArray();
            assertTrue(bytes.length > 0, "Tệp migration không được rỗng: " + filename);
            boolean hasUtf8Bom = bytes.length >= 3
                    && (bytes[0] & 0xFF) == 0xEF
                    && (bytes[1] & 0xFF) == 0xBB
                    && (bytes[2] & 0xFF) == 0xBF;
            assertFalse(hasUtf8Bom, "Tệp migration không được chứa UTF-8 BOM: " + filename);
        }

        List<Integer> expected = new ArrayList<>();
        for (int i = 1; i <= versions.size(); i++) {
            expected.add(i);
        }
        assertEquals(expected, new ArrayList<>(versions), "Phiên bản migration phải liên tiếp bắt đầu từ 1");
    }

    @Test
    void migrationFiles_containValidMySql8AdditiveSql() throws Exception {
        Resource[] resources = loadMigrations();
        for (Resource resource : resources) {
            String filename = resource.getFilename();
            String sql = resource.getContentAsString(StandardCharsets.UTF_8);
            String upper = sql.toUpperCase(Locale.ROOT).replaceAll("\\s+", " ");

            assertFalse(upper.contains("CREATE INDEX IF NOT EXISTS"),
                    "MySQL 8.0 không hỗ trợ 'CREATE INDEX IF NOT EXISTS' trong " + filename);
            assertFalse(upper.contains("DROP TABLE"),
                    "Migration không được chứa 'DROP TABLE' trong " + filename);
            assertFalse(upper.contains("TRUNCATE TABLE"),
                    "Migration không được chứa 'TRUNCATE TABLE' trong " + filename);
        }
    }

    @Test
    void baselineMigration_definesTablesForAllJpaEntities() throws Exception {
        Resource[] resources = loadMigrations();
        Resource v1 = Arrays.stream(resources)
                .filter(r -> "V1__baseline_schema.sql".equals(r.getFilename()))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Không tìm thấy V1__baseline_schema.sql"));

        String v1Sql = v1.getContentAsString(StandardCharsets.UTF_8);
        Set<String> declaredTables = new HashSet<>();
        Matcher matcher = CREATE_TABLE_PATTERN.matcher(v1Sql);
        while (matcher.find()) {
            declaredTables.add(matcher.group(1).toLowerCase(Locale.ROOT));
        }

        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Entity.class));

        Set<String> expectedTables = new TreeSet<>();
        for (BeanDefinition bd : scanner.findCandidateComponents("com.hourlink")) {
            Class<?> entityClass = Class.forName(bd.getBeanClassName());
            Table tableAnnotation = entityClass.getAnnotation(Table.class);
            String tableName = (tableAnnotation != null && !tableAnnotation.name().isBlank())
                    ? tableAnnotation.name()
                    : entityClass.getSimpleName();
            expectedTables.add(tableName.toLowerCase(Locale.ROOT));

            for (Field field : entityClass.getDeclaredFields()) {
                JoinTable joinTable = field.getAnnotation(JoinTable.class);
                if (joinTable != null && !joinTable.name().isBlank()) {
                    expectedTables.add(joinTable.name().toLowerCase(Locale.ROOT));
                }
            }
        }

        assertFalse(expectedTables.isEmpty(), "Phải quét được ít nhất một JPA @Entity trong com.hourlink");

        List<String> missingTables = expectedTables.stream()
                .filter(table -> !declaredTables.contains(table))
                .toList();
        assertTrue(missingTables.isEmpty(),
                "V1__baseline_schema.sql còn thiếu bảng cho các JPA Entity/JoinTable: " + missingTables);
    }

    private Resource[] loadMigrations() throws Exception {
        PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
        return resolver.getResources("classpath*:db/migration/*.sql");
    }
}
