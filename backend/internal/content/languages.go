package content

var Languages = []Language{
	{Code: "en", Name: "English", NativeName: "English"},
	{Code: "te", Name: "Telugu", NativeName: "తెలుగు"},
	{Code: "hi", Name: "Hindi", NativeName: "हिन्दी"},
	{Code: "kn", Name: "Kannada", NativeName: "ಕನ್ನಡ"},
	{Code: "ta", Name: "Tamil", NativeName: "தமிழ்"},
	{Code: "ml", Name: "Malayalam", NativeName: "മലയാളം"},
}

func IsLanguage(code string) bool {
	for _, language := range Languages {
		if language.Code == code {
			return true
		}
	}
	return false
}
