package community

import (
	"context"
	"crypto/tls"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"mime"
	"net"
	"net/mail"
	"net/smtp"
	"strconv"
	"strings"
	"time"

	"github.com/anilreddy/Gita-Website/backend/internal/content"
)

type Mailer interface {
	SendMagicLink(context.Context, string, string, string) error
	SendSuggestionUpdate(context.Context, content.CommunityNotification, string) error
}

type SMTPConfig struct {
	Host     string
	Port     int
	Username string
	Password string
	From     string
}

type SMTPMailer struct {
	config SMTPConfig
	from   *mail.Address
}

func NewSMTPMailer(config SMTPConfig) (*SMTPMailer, error) {
	if strings.TrimSpace(config.Host) == "" || config.Port < 1 || config.Port > 65535 {
		return nil, errors.New("SMTP host and port are required")
	}
	if (config.Username == "") != (config.Password == "") {
		return nil, errors.New("SMTP username and password must be configured together")
	}
	from, err := mail.ParseAddress(config.From)
	if err != nil || from.Address == "" || strings.ContainsAny(config.From, "\r\n") {
		return nil, errors.New("a valid SMTP sender address is required")
	}
	return &SMTPMailer{config: config, from: from}, nil
}

func (m *SMTPMailer) SendMagicLink(ctx context.Context, recipient, locale, link string) error {
	to, err := parseMailbox(recipient)
	if err != nil {
		return err
	}
	subject, opening, instructions, ignore := magicCopy(locale)
	body := fmt.Sprintf("%s\n\n%s\n\n%s\n\n%s\n\nGITA\n", opening, instructions, link, ignore)
	return m.send(ctx, to, subject, body)
}

func (m *SMTPMailer) SendSuggestionUpdate(ctx context.Context, notification content.CommunityNotification, link string) error {
	to, err := parseMailbox(notification.Email)
	if err != nil {
		return err
	}
	subject, greeting, status, note, reference := suggestionCopy(
		notification.PreferredLocale, notification.Status,
		notification.Chapter, notification.Verse, notification.Language,
	)
	name := strings.TrimSpace(strings.ReplaceAll(strings.ReplaceAll(notification.DisplayName, "\r", " "), "\n", " "))
	if name == "" {
		name = "Gita reader"
	}
	body := fmt.Sprintf("%s %s,\n\n%s\n\n%s\n\n%s\n\n%s\n\nGITA\n", greeting, name, status, reference, note, link)
	return m.send(ctx, to, subject, body)
}

func (m *SMTPMailer) send(ctx context.Context, recipient *mail.Address, subject, body string) error {
	address := net.JoinHostPort(m.config.Host, strconv.Itoa(m.config.Port))
	dialer := net.Dialer{Timeout: 5 * time.Second}
	connection, err := dialer.DialContext(ctx, "tcp", address)
	if err != nil {
		return fmt.Errorf("connect to SMTP server: %w", err)
	}
	defer connection.Close()
	deadline := time.Now().Add(8 * time.Second)
	if contextDeadline, ok := ctx.Deadline(); ok && contextDeadline.Before(deadline) {
		deadline = contextDeadline
	}
	_ = connection.SetDeadline(deadline)
	stopClose := context.AfterFunc(ctx, func() { _ = connection.Close() })
	defer stopClose()

	var smtpConnection net.Conn = connection
	tlsConfig := &tls.Config{ServerName: m.config.Host, MinVersion: tls.VersionTLS12}
	if m.config.Port == 465 {
		tlsConnection := tls.Client(connection, tlsConfig)
		if err := tlsConnection.HandshakeContext(ctx); err != nil {
			return fmt.Errorf("establish SMTP TLS: %w", err)
		}
		smtpConnection = tlsConnection
	}
	client, err := smtp.NewClient(smtpConnection, m.config.Host)
	if err != nil {
		return fmt.Errorf("start SMTP session: %w", err)
	}
	defer client.Close()
	if m.config.Port != 465 {
		if supported, _ := client.Extension("STARTTLS"); !supported {
			return errors.New("SMTP server does not offer STARTTLS")
		}
		if err := client.StartTLS(tlsConfig); err != nil {
			return fmt.Errorf("establish SMTP STARTTLS: %w", err)
		}
	}
	if m.config.Username != "" {
		if err := client.Auth(smtp.PlainAuth("", m.config.Username, m.config.Password, m.config.Host)); err != nil {
			return fmt.Errorf("authenticate with SMTP server: %w", err)
		}
	}
	if err := client.Mail(m.from.Address); err != nil {
		return fmt.Errorf("set SMTP sender: %w", err)
	}
	if err := client.Rcpt(recipient.Address); err != nil {
		return fmt.Errorf("set SMTP recipient: %w", err)
	}
	writer, err := client.Data()
	if err != nil {
		return fmt.Errorf("open SMTP message: %w", err)
	}
	encodedBody := base64.StdEncoding.EncodeToString([]byte(body))
	var foldedBody strings.Builder
	for len(encodedBody) > 76 {
		foldedBody.WriteString(encodedBody[:76])
		foldedBody.WriteString("\r\n")
		encodedBody = encodedBody[76:]
	}
	foldedBody.WriteString(encodedBody)
	message := fmt.Sprintf("From: %s\r\nTo: %s\r\nSubject: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n%s\r\n", m.from.String(), recipient.String(), mime.QEncoding.Encode("UTF-8", subject), foldedBody.String())
	if _, err := io.WriteString(writer, message); err != nil {
		_ = writer.Close()
		return fmt.Errorf("write SMTP message: %w", err)
	}
	if err := writer.Close(); err != nil {
		return fmt.Errorf("finish SMTP message: %w", err)
	}
	if err := client.Quit(); err != nil {
		return fmt.Errorf("close SMTP session: %w", err)
	}
	return nil
}

func parseMailbox(value string) (*mail.Address, error) {
	address, err := mail.ParseAddress(value)
	if err != nil || address.Address == "" || strings.ContainsAny(value, "\r\n") {
		return nil, errors.New("recipient email address is invalid")
	}
	return address, nil
}

func magicCopy(locale string) (subject, opening, instructions, ignore string) {
	switch locale {
	case "te":
		return "GITAలోకి సైన్ ఇన్ చేయండి", "నమస్కారం,", "క్రింది లింక్‌ను తెరిచి మీ కమ్యూనిటీ ఖాతాలోకి సైన్ ఇన్ చేయండి.", "ఈ లింక్ 15 నిమిషాల్లో గడువు ముగుస్తుంది, ఒక్కసారి మాత్రమే ఉపయోగించవచ్చు. మీరు ఈ అభ్యర్థన చేయకపోతే ఈ సందేశాన్ని పట్టించుకోకండి."
	case "hi":
		return "GITA में साइन इन करें", "नमस्कार,", "अपने समुदाय खाते में साइन इन करने के लिए नीचे दिया गया लिंक खोलें।", "यह लिंक 15 मिनट में समाप्त हो जाएगा और केवल एक बार उपयोग किया जा सकता है। यदि आपने अनुरोध नहीं किया, तो इस संदेश को अनदेखा करें।"
	case "kn":
		return "GITA ಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ", "ನಮಸ್ಕಾರ,", "ನಿಮ್ಮ ಸಮುದಾಯ ಖಾತೆಗೆ ಸೈನ್ ಇನ್ ಮಾಡಲು ಕೆಳಗಿನ ಲಿಂಕ್ ತೆರೆಯಿರಿ.", "ಈ ಲಿಂಕ್ 15 ನಿಮಿಷಗಳಲ್ಲಿ ಅವಧಿ ಮುಗಿಯುತ್ತದೆ ಮತ್ತು ಒಮ್ಮೆ ಮಾತ್ರ ಬಳಸಬಹುದು. ನೀವು ಇದನ್ನು ಕೇಳಿರದಿದ್ದರೆ, ಈ ಸಂದೇಶವನ್ನು ನಿರ್ಲಕ್ಷಿಸಿ."
	case "ta":
		return "GITA-வில் உள்நுழையுங்கள்", "வணக்கம்,", "உங்கள் சமூகக் கணக்கில் உள்நுழைய கீழே உள்ள இணைப்பைத் திறக்கவும்.", "இந்த இணைப்பு 15 நிமிடங்களில் காலாவதியாகும்; ஒருமுறை மட்டுமே பயன்படுத்தலாம். நீங்கள் கோரவில்லை என்றால், இந்தச் செய்தியைப் புறக்கணிக்கவும்."
	case "ml":
		return "GITA-യിൽ പ്രവേശിക്കുക", "നമസ്കാരം,", "നിങ്ങളുടെ കമ്മ്യൂണിറ്റി അക്കൗണ്ടിൽ പ്രവേശിക്കാൻ താഴെയുള്ള ലിങ്ക് തുറക്കുക.", "ഈ ലിങ്ക് 15 മിനിറ്റിനകം കാലഹരണപ്പെടും; ഒരിക്കൽ മാത്രമേ ഉപയോഗിക്കാനാകൂ. നിങ്ങൾ അഭ്യർത്ഥിച്ചിട്ടില്ലെങ്കിൽ ഈ സന്ദേശം അവഗണിക്കുക."
	default:
		return "Sign in to GITA", "Hello,", "Open this link to sign in to your GITA community account.", "This link expires in 15 minutes and can only be used once. If you did not request it, you can ignore this message."
	}
}

func suggestionCopy(locale string, status content.TranslationSuggestionStatus, chapter, verse int, language string) (subject, greeting, message, note, reference string) {
	reference = fmt.Sprintf("Bhagavad Gita %d:%d · %s", chapter, verse, language)
	switch status {
	case content.SuggestionInReview:
		message = "An editor has started reviewing your translation suggestion."
		note = "You can follow its status in your community account."
	case content.SuggestionAccepted:
		message = "Your suggestion was accepted for editorial follow-up."
		note = "Acceptance is not publication. It does not change or publish any canonical translation; an authorized editor must continue the separate review and publication process."
	default:
		message = "An editor has declined your translation suggestion."
		note = "The published translation has not been changed. You can review the decision note in your community account."
	}
	subject = "Update on your GITA translation suggestion"
	greeting = "Hello"
	switch locale {
	case "te":
		subject, greeting = "మీ GITA అనువాద సూచనపై సమాచారం", "నమస్కారం"
		switch status {
		case content.SuggestionInReview:
			message, note = "మీ అనువాద సూచనను సంపాదకుడు సమీక్షించడం ప్రారంభించారు.", "మీ కమ్యూనిటీ ఖాతాలో స్థితిని చూడవచ్చు."
		case content.SuggestionAccepted:
			message = "మీ సూచనను తదుపరి సంపాదకీయ పరిశీలన కోసం స్వీకరించారు."
			note = "స్వీకరించడం ప్రచురణ కాదు. ఇది ప్రస్తుత అనువాదాన్ని మార్చదు లేదా ప్రచురించదు; అధీకృత సంపాదకుడు వేరు సమీక్ష, ప్రచురణ ప్రక్రియను కొనసాగించాలి."
		default:
			message, note = "మీ అనువాద సూచనను సంపాదకుడు అంగీకరించలేదు.", "ప్రచురిత అనువాదం మారలేదు. మీ ఖాతాలో నిర్ణయ గమనికను చూడవచ్చు."
		}
	case "hi":
		subject, greeting = "आपके GITA अनुवाद सुझाव की स्थिति", "नमस्कार"
		switch status {
		case content.SuggestionInReview:
			message, note = "एक संपादक ने आपके अनुवाद सुझाव की समीक्षा शुरू कर दी है।", "आप अपने समुदाय खाते में इसकी स्थिति देख सकते हैं।"
		case content.SuggestionAccepted:
			message = "आपका सुझाव आगे की संपादकीय समीक्षा के लिए स्वीकार किया गया है।"
			note = "स्वीकृति प्रकाशन नहीं है। इससे कोई मौजूदा अनुवाद नहीं बदलता या प्रकाशित नहीं होता; अधिकृत संपादक को अलग समीक्षा और प्रकाशन प्रक्रिया पूरी करनी होगी।"
		default:
			message, note = "संपादक ने आपका अनुवाद सुझाव स्वीकार नहीं किया।", "प्रकाशित अनुवाद नहीं बदला है। निर्णय टिप्पणी आपके खाते में देखें।"
		}
	case "kn":
		subject, greeting = "ನಿಮ್ಮ GITA ಅನುವಾದ ಸಲಹೆಯ ಸ್ಥಿತಿ", "ನಮಸ್ಕಾರ"
		switch status {
		case content.SuggestionInReview:
			message, note = "ಸಂಪಾದಕರು ನಿಮ್ಮ ಅನುವಾದ ಸಲಹೆಯನ್ನು ಪರಿಶೀಲಿಸಲು ಆರಂಭಿಸಿದ್ದಾರೆ.", "ನಿಮ್ಮ ಸಮುದಾಯ ಖಾತೆಯಲ್ಲಿ ಸ್ಥಿತಿಯನ್ನು ನೋಡಬಹುದು."
		case content.SuggestionAccepted:
			message = "ಮುಂದಿನ ಸಂಪಾದಕೀಯ ಪರಿಶೀಲನೆಗಾಗಿ ನಿಮ್ಮ ಸಲಹೆಯನ್ನು ಸ್ವೀಕರಿಸಲಾಗಿದೆ."
			note = "ಸ್ವೀಕೃತಿ ಪ್ರಕಟಣೆ ಅಲ್ಲ. ಇದರಿಂದ ಪ್ರಕಟಿತ ಅನುವಾದ ಬದಲಾಗುವುದಿಲ್ಲ ಅಥವಾ ಪ್ರಕಟವಾಗುವುದಿಲ್ಲ; ಅಧಿಕೃತ ಸಂಪಾದಕರು ಪ್ರತ್ಯೇಕ ಪರಿಶೀಲನೆ ಮತ್ತು ಪ್ರಕಟಣೆ ಪ್ರಕ್ರಿಯೆಯನ್ನು ಪೂರ್ಣಗೊಳಿಸಬೇಕು."
		default:
			message, note = "ಸಂಪಾದಕರು ನಿಮ್ಮ ಅನುವಾದ ಸಲಹೆಯನ್ನು ಸ್ವೀಕರಿಸಲಿಲ್ಲ.", "ಪ್ರಕಟಿತ ಅನುವಾದ ಬದಲಾಗಿಲ್ಲ. ನಿರ್ಧಾರದ ಟಿಪ್ಪಣಿಯನ್ನು ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ನೋಡಿ."
		}
	case "ta":
		subject, greeting = "உங்கள் GITA மொழிபெயர்ப்பு பரிந்துரை நிலை", "வணக்கம்"
		switch status {
		case content.SuggestionInReview:
			message, note = "ஒரு ஆசிரியர் உங்கள் மொழிபெயர்ப்பு பரிந்துரையை மதிப்பாய்வு செய்யத் தொடங்கியுள்ளார்.", "உங்கள் சமூகக் கணக்கில் நிலையைப் பார்க்கலாம்."
		case content.SuggestionAccepted:
			message = "மேலும் ஆசிரியர் மதிப்பாய்வுக்காக உங்கள் பரிந்துரை ஏற்கப்பட்டது."
			note = "ஏற்பது வெளியீடு அல்ல. இது ஏற்கனவே உள்ள மொழிபெயர்ப்பை மாற்றவோ வெளியிடவோ செய்யாது; அங்கீகரிக்கப்பட்ட ஆசிரியர் தனியான மதிப்பாய்வு மற்றும் வெளியீட்டு செயல்முறையை முடிக்க வேண்டும்."
		default:
			message, note = "ஆசிரியர் உங்கள் மொழிபெயர்ப்பு பரிந்துரையை ஏற்கவில்லை.", "வெளியிடப்பட்ட மொழிபெயர்ப்பு மாறவில்லை. முடிவு குறிப்பை உங்கள் கணக்கில் பார்க்கவும்."
		}
	case "ml":
		subject, greeting = "നിങ്ങളുടെ GITA വിവർത്തന നിർദ്ദേശത്തിന്റെ നില", "നമസ്കാരം"
		switch status {
		case content.SuggestionInReview:
			message, note = "ഒരു എഡിറ്റർ നിങ്ങളുടെ വിവർത്തന നിർദ്ദേശം പരിശോധിക്കാൻ തുടങ്ങി.", "നിങ്ങളുടെ കമ്മ്യൂണിറ്റി അക്കൗണ്ടിൽ നില പിന്തുടരാം."
		case content.SuggestionAccepted:
			message = "കൂടുതൽ എഡിറ്റോറിയൽ പരിശോധനയ്ക്കായി നിങ്ങളുടെ നിർദ്ദേശം സ്വീകരിച്ചു."
			note = "സ്വീകരിച്ചത് പ്രസിദ്ധീകരണമല്ല. ഇത് നിലവിലെ വിവർത്തനം മാറ്റുകയോ പ്രസിദ്ധീകരിക്കുകയോ ചെയ്യില്ല; അധികാരപ്പെട്ട എഡിറ്റർ വേറിട്ട പരിശോധനയും പ്രസിദ്ധീകരണ നടപടിയും പൂർത്തിയാക്കണം."
		default:
			message, note = "എഡിറ്റർ നിങ്ങളുടെ വിവർത്തന നിർദ്ദേശം സ്വീകരിച്ചില്ല.", "പ്രസിദ്ധീകരിച്ച വിവർത്തനം മാറിയിട്ടില്ല. തീരുമാന കുറിപ്പ് നിങ്ങളുടെ അക്കൗണ്ടിൽ കാണുക."
		}
	}
	return subject, greeting, message, note, reference
}
