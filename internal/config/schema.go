package config

// Top-level config file
type Config struct {
	Version   string     `yaml:"version" json:"version"`
	Server    Server     `yaml:"server" json:"server"`
	Auth      Auth       `yaml:"auth" json:"auth"`
	Endpoints []Endpoint `yaml:"endpoints" json:"endpoints"`
}

type Server struct {
	Port    int     `yaml:"port" json:"port"`
	Prefix  string  `yaml:"prefix" json:"prefix"`
	CORS    CORS    `yaml:"cors" json:"cors"`
	Latency Latency `yaml:"latency" json:"latency"`
}

type CORS struct {
	Enabled bool     `yaml:"enabled" json:"enabled"`
	Origins []string `yaml:"origins" json:"origins"`
}

type Latency struct {
	Min int `yaml:"min" json:"min"` // milliseconds
	Max int `yaml:"max" json:"max"`
}

type Auth struct {
	Enabled bool        `yaml:"enabled" json:"enabled"`
	Header  string      `yaml:"header" json:"header"`
	Scheme  string      `yaml:"scheme" json:"scheme"`
	Tokens  []AuthToken `yaml:"tokens" json:"tokens"`
}

type AuthToken struct {
	Value string `yaml:"value" json:"value"`
	Label string `yaml:"label" json:"label"`
}

type Endpoint struct {
	ID          string `yaml:"id" json:"id"`
	Path        string `yaml:"path" json:"path"`
	Method      string `yaml:"method" json:"method"`
	Description string `yaml:"description" json:"description"`
	Cases       []Case `yaml:"cases" json:"cases"`
}

type Case struct {
	ID       string   `yaml:"id" json:"id"`
	Name     string   `yaml:"name" json:"name"`
	Priority int      `yaml:"priority" json:"priority"`
	Match    Match    `yaml:"match" json:"match"`
	Response Response `yaml:"response" json:"response"`
}

type Match struct {
	Auth    string            `yaml:"auth" json:"auth"`       // token label
	Query   map[string]string `yaml:"query" json:"query"`     // key: value or regex
	Headers map[string]string `yaml:"headers" json:"headers"` // key: value or regex
	Body    map[string]string `yaml:"body" json:"body"`       // gjson path: value
}

type Response struct {
	Status  int               `yaml:"status" json:"status"`
	Headers map[string]string `yaml:"headers" json:"headers"`
	Body    interface{}       `yaml:"body" json:"body"`
	Latency *Latency          `yaml:"latency" json:"latency,omitempty"` // overrides server default
}
