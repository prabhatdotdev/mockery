package config

import (
	"maps"
	"reflect"
	"slices"
)

// Clone gives editors and running servers independent ownership of configuration.
func Clone(c *Config) *Config {
	if c == nil {
		return nil
	}
	out := *c
	out.Server.CORS.Origins = slices.Clone(c.Server.CORS.Origins)
	out.Auth.Tokens = slices.Clone(c.Auth.Tokens)
	out.Endpoints = slices.Clone(c.Endpoints)
	for i := range out.Endpoints {
		out.Endpoints[i].Cases = slices.Clone(c.Endpoints[i].Cases)
		for j := range out.Endpoints[i].Cases {
			original := c.Endpoints[i].Cases[j]
			item := &out.Endpoints[i].Cases[j]
			item.Match.Query = maps.Clone(original.Match.Query)
			item.Match.Headers = maps.Clone(original.Match.Headers)
			item.Match.Body = maps.Clone(original.Match.Body)
			item.Response.Headers = maps.Clone(original.Response.Headers)
			if original.Response.Latency != nil {
				latency := *original.Response.Latency
				item.Response.Latency = &latency
			}
			if original.Response.Body != nil {
				item.Response.Body = cloneValue(reflect.ValueOf(original.Response.Body)).Interface()
			}
		}
	}
	return &out
}

// Preserve numeric and container types from both JSON and YAML response bodies.
func cloneValue(v reflect.Value) reflect.Value {
	switch v.Kind() {
	case reflect.Interface, reflect.Pointer:
		if v.IsNil() {
			return v
		}
		out := reflect.New(v.Type()).Elem()
		if v.Kind() == reflect.Pointer {
			out.Set(reflect.New(v.Type().Elem()))
			out.Elem().Set(cloneValue(v.Elem()))
		} else {
			out.Set(cloneValue(v.Elem()))
		}
		return out
	case reflect.Map:
		if v.IsNil() {
			return v
		}
		out := reflect.MakeMapWithSize(v.Type(), v.Len())
		for iter := v.MapRange(); iter.Next(); {
			out.SetMapIndex(iter.Key(), cloneValue(iter.Value()))
		}
		return out
	case reflect.Slice, reflect.Array:
		var out reflect.Value
		if v.Kind() == reflect.Slice {
			if v.IsNil() {
				return v
			}
			out = reflect.MakeSlice(v.Type(), v.Len(), v.Len())
		} else {
			out = reflect.New(v.Type()).Elem()
		}
		for i := 0; i < v.Len(); i++ {
			out.Index(i).Set(cloneValue(v.Index(i)))
		}
		return out
	case reflect.Struct:
		out := reflect.New(v.Type()).Elem()
		out.Set(v)
		for i := 0; i < v.NumField(); i++ {
			if v.Type().Field(i).IsExported() {
				out.Field(i).Set(cloneValue(v.Field(i)))
			}
		}
		return out
	default:
		return v
	}
}
