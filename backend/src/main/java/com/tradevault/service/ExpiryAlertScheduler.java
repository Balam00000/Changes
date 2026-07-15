package com.tradevault.service;

import com.tradevault.entity.BankGuarantee;
import com.tradevault.entity.LetterOfCredit;
import com.tradevault.repository.BankGuaranteeRepository;
import com.tradevault.repository.LetterOfCreditRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;
import com.tradevault.entity.enums.LetterOfCreditStatus;
import com.tradevault.entity.enums.BankGuaranteeStatus;

/**
 * ExpiryAlertScheduler — runs the platform's scheduled batch jobs.
 *
 * Schedule (Spring 6-field cron, second minute hour day month weekday):
 *   - Overdue Detection   — daily 00:00 → ExportBillService.markOverdueBills()
 *   - LC Auto-Expiry      — daily 01:00 → LetterOfCreditService.expireLcsPastExpiry()
 *   - Expiry Alerts       — daily 06:00 → 7-day LC / 14-day BG warning notifications
 *   - Compliance Review   — every 6 hours → SanctionsScreeningService.notifyPendingComplianceCases()
 *   - Report Generation   — daily 23:00 → TradeReportService.generateDailyReports()
 */
@Component
public class ExpiryAlertScheduler {

    private static final Logger logger = LoggerFactory.getLogger(ExpiryAlertScheduler.class);

    // Alert thresholds (days before expiry)
    private static final int LC_ALERT_DAYS  = 7;
    private static final int BG_ALERT_DAYS  = 14;

    private final LetterOfCreditRepository lcRepository;
    private final BankGuaranteeRepository bgRepository;
    private final NotificationService notificationService;
    private final ExportBillService exportBillService;
    private final LetterOfCreditService letterOfCreditService;
    private final SanctionsScreeningService sanctionsScreeningService;
    private final TradeReportService tradeReportService;

    public ExpiryAlertScheduler(
            LetterOfCreditRepository lcRepository,
            BankGuaranteeRepository bgRepository,
            NotificationService notificationService,
            ExportBillService exportBillService,
            LetterOfCreditService letterOfCreditService,
            SanctionsScreeningService sanctionsScreeningService,
            TradeReportService tradeReportService) {
        this.lcRepository = lcRepository;
        this.bgRepository = bgRepository;
        this.notificationService = notificationService;
        this.exportBillService = exportBillService;
        this.letterOfCreditService = letterOfCreditService;
        this.sanctionsScreeningService = sanctionsScreeningService;
        this.tradeReportService = tradeReportService;
    }

    // ─── Overdue Detection Job (daily 00:00) ──────────────────────────────────

    /**
     * Runs every day at midnight. Flags export bills whose maturity date has passed as OVERDUE.
     */
    @Scheduled(cron = "0 0 0 * * *")
    public void detectOverdueBills() {
        logger.info("ExpiryAlertScheduler: Starting overdue export-bill detection");
        try {
            int updated = exportBillService.markOverdueBills();
            logger.info("ExpiryAlertScheduler: Overdue detection complete — {} bill(s) marked OVERDUE", updated);
        } catch (Exception e) {
            logger.error("ExpiryAlertScheduler: Overdue detection job failed unexpectedly: {}", e.getMessage(), e);
        }
    }

    // ─── LC Auto-Expiry Job (daily 01:00) ─────────────────────────────────────

    /**
     * Runs every day at 01:00. Auto-expires letters of credit whose expiry date has passed.
     */
    @Scheduled(cron = "0 0 1 * * *")
    public void autoExpireLetterOfCredits() {
        logger.info("ExpiryAlertScheduler: Starting LC auto-expiry sweep");
        try {
            int expired = letterOfCreditService.expireLcsPastExpiry();
            logger.info("ExpiryAlertScheduler: LC auto-expiry complete — {} LC(s) expired", expired);
        } catch (Exception e) {
            logger.error("ExpiryAlertScheduler: LC auto-expiry job failed unexpectedly: {}", e.getMessage(), e);
        }
    }

    // ─── Compliance Review Job (every 6 hours) ────────────────────────────────

    /**
     * Runs every 6 hours. Notifies compliance staff of pending compliance cases.
     */
    @Scheduled(cron = "0 0 */6 * * *")
    public void reviewPendingComplianceCases() {
        logger.info("ExpiryAlertScheduler: Starting compliance review sweep");
        try {
            int notified = sanctionsScreeningService.notifyPendingComplianceCases();
            logger.info("ExpiryAlertScheduler: Compliance review complete — {} pending case notification(s) sent", notified);
        } catch (Exception e) {
            logger.error("ExpiryAlertScheduler: Compliance review job failed unexpectedly: {}", e.getMessage(), e);
        }
    }

    // ─── Daily Report Generation Job (daily 23:00) ────────────────────────────

    /**
     * Runs every day at 23:00. Generates the standard daily trade report(s).
     */
    @Scheduled(cron = "0 0 23 * * *")
    public void generateDailyReports() {
        logger.info("ExpiryAlertScheduler: Starting daily report generation");
        try {
            int generated = tradeReportService.generateDailyReports();
            logger.info("ExpiryAlertScheduler: Daily report generation complete — {} report(s) generated", generated);
        } catch (Exception e) {
            logger.error("ExpiryAlertScheduler: Daily report generation job failed unexpectedly: {}", e.getMessage(), e);
        }
    }

    // ─── LC Expiry Alert Job ──────────────────────────────────────────────────

    /**
     * Runs every day at 06:00 UTC.
     * Scans all ACTIVE / AMENDED LCs expiring within 7 days and notifies the client.
     */
    @Scheduled(cron = "0 0 6 * * *")
    public void checkLcExpiry() {
        logger.info("ExpiryAlertScheduler: Starting LC expiry check (threshold={} days)", LC_ALERT_DAYS);
        LocalDate alertCutoff = LocalDate.now().plusDays(LC_ALERT_DAYS);

        try {
            List<LetterOfCredit> expiringActiveLCs   = lcRepository.findByStatusAndExpiryDateBefore(LetterOfCreditStatus.ACTIVE,  alertCutoff);
            List<LetterOfCredit> expiringAmendedLCs  = lcRepository.findByStatusAndExpiryDateBefore(LetterOfCreditStatus.AMENDED, alertCutoff);

            int totalAlerted = 0;

            for (LetterOfCredit lc : expiringActiveLCs) {
                sendLcExpiryAlert(lc);
                totalAlerted++;
            }
            for (LetterOfCredit lc : expiringAmendedLCs) {
                sendLcExpiryAlert(lc);
                totalAlerted++;
            }

            logger.info("ExpiryAlertScheduler: LC expiry check complete — {} LCs alerted (expiring before {})",
                    totalAlerted, alertCutoff);
        } catch (Exception e) {
            logger.error("ExpiryAlertScheduler: LC expiry job failed unexpectedly: {}", e.getMessage(), e);
        }
    }

    private void sendLcExpiryAlert(LetterOfCredit lc) {
        long daysLeft = LocalDate.now().until(lc.getExpiryDate()).getDays();
        String title = "⚠️ LC Expiry Warning — " + lc.getLcNumber();
        String message = String.format(
                "Your Letter of Credit %s (Amount: %s %s) is expiring in %d day(s) on %s. Please take action.",
                lc.getLcNumber(), lc.getAmount(), lc.getCurrency(), daysLeft, lc.getExpiryDate());
        try {
            Long userId = lc.getClient().getId();
            notificationService.sendNotification(userId, title, message, "LC");
            logger.warn("LC expiry alert sent: lcNumber='{}', clientId={}, daysLeft={}, expiryDate={}",
                    lc.getLcNumber(), userId, daysLeft, lc.getExpiryDate());
        } catch (Exception e) {
            logger.error("Failed to send LC expiry alert for lcNumber='{}': {}", lc.getLcNumber(), e.getMessage(), e);
        }
    }

    // ─── BG Expiry Alert Job ──────────────────────────────────────────────────

    /**
     * Runs every day at 06:00 UTC.
     * Scans all ACTIVE BGs expiring within 14 days and notifies the client.
     */
    @Scheduled(cron = "0 0 6 * * *")
    public void checkBgExpiry() {
        logger.info("ExpiryAlertScheduler: Starting BG expiry check (threshold={} days)", BG_ALERT_DAYS);
        LocalDate alertCutoff = LocalDate.now().plusDays(BG_ALERT_DAYS);

        try {
            List<BankGuarantee> expiringBGs = bgRepository.findByStatusAndExpiryDateBefore(BankGuaranteeStatus.ACTIVE, alertCutoff);
            int totalAlerted = 0;

            for (BankGuarantee bg : expiringBGs) {
                long daysLeft = LocalDate.now().until(bg.getExpiryDate()).getDays();
                String title = "⚠️ BG Expiry Warning — " + bg.getBgNumber();
                String message = String.format(
                        "Your Bank Guarantee %s (Amount: %s %s) is expiring in %d day(s) on %s. Please take action.",
                        bg.getBgNumber(), bg.getAmount(), bg.getCurrency(), daysLeft, bg.getExpiryDate());
                try {
                    Long userId = bg.getClient().getId();
                    notificationService.sendNotification(userId, title, message, "BankGuarantee");
                    logger.warn("BG expiry alert sent: bgNumber='{}', clientId={}, daysLeft={}, expiryDate={}",
                            bg.getBgNumber(), userId, daysLeft, bg.getExpiryDate());
                    totalAlerted++;
                } catch (Exception e) {
                    logger.error("Failed to send BG expiry alert for bgNumber='{}': {}", bg.getBgNumber(), e.getMessage(), e);
                }
            }

            logger.info("ExpiryAlertScheduler: BG expiry check complete — {} BGs alerted (expiring before {})",
                    totalAlerted, alertCutoff);
        } catch (Exception e) {
            logger.error("ExpiryAlertScheduler: BG expiry job failed unexpectedly: {}", e.getMessage(), e);
        }
    }
}
