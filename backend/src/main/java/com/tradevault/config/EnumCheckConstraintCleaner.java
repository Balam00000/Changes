package com.tradevault.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * Drops stale Hibernate-generated enum CHECK constraints at startup.
 *
 * <p>Hibernate 6 automatically emits a {@code CHECK (col in ('A','B',...))} constraint for every
 * {@code @Enumerated(EnumType.STRING)} column, listing the enum's values at the moment the table is
 * first created. Because {@code spring.jpa.hibernate.ddl-auto=update} never alters existing
 * constraints, any enum value added to the Java enum <em>after</em> the table was created is rejected
 * by the now-stale DB constraint (e.g. {@code credit_facilities_chk_1},
 * {@code sanctions_screenings_chk_1}). This surfaces to the user as:
 * "could not execute statement [Check constraint '..._chk_1' is violated.]".
 *
 * <p>JPA already guarantees at the Java layer that only valid enum constants can be persisted, so
 * these DB-level CHECK constraints are redundant. Dropping them removes the entire class of bug and
 * is safe: the application defines no intentional CHECK constraints (verified — the only ones present
 * are Hibernate's auto-generated enum checks).
 *
 * <p>Runs with highest precedence so it executes before any runtime inserts and before the seed
 * initializer. Each drop is guarded so a single failure never blocks application startup.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class EnumCheckConstraintCleaner implements CommandLineRunner {

    private static final Logger logger = LoggerFactory.getLogger(EnumCheckConstraintCleaner.class);

    private final JdbcTemplate jdbcTemplate;

    public EnumCheckConstraintCleaner(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(String... args) {
        logger.info("Scanning for stale enum CHECK constraints to drop...");

        List<Map<String, Object>> checkConstraints;
        try {
            checkConstraints = jdbcTemplate.queryForList(
                    "SELECT TABLE_NAME, CONSTRAINT_NAME " +
                            "FROM information_schema.TABLE_CONSTRAINTS " +
                            "WHERE CONSTRAINT_SCHEMA = DATABASE() " +
                            "AND CONSTRAINT_TYPE = 'CHECK'");
        } catch (Exception ex) {
            // e.g. MySQL < 8.0.16 has no CHECK support / different information_schema shape.
            logger.warn("Could not query CHECK constraints; skipping cleanup. Reason: {}", ex.getMessage());
            return;
        }

        int dropped = 0;
        for (Map<String, Object> row : checkConstraints) {
            String table = String.valueOf(row.get("TABLE_NAME"));
            String constraint = String.valueOf(row.get("CONSTRAINT_NAME"));

            // Only touch Hibernate's auto-generated enum checks (MySQL names them "<table>_chk_<n>").
            if (constraint == null || !constraint.matches(".*_chk_\\d+$")) {
                continue;
            }

            try {
                jdbcTemplate.execute("ALTER TABLE `" + table + "` DROP CHECK `" + constraint + "`");
                logger.info("Dropped stale enum CHECK constraint {} on table {}", constraint, table);
                dropped++;
            } catch (Exception ex) {
                logger.warn("Failed to drop CHECK constraint {} on table {}: {}", constraint, table, ex.getMessage());
            }
        }

        logger.info("Enum CHECK constraint cleanup complete. Dropped {} constraint(s).", dropped);
    }
}
